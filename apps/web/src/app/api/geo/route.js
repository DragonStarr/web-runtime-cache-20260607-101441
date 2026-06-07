// ЕДИНЫЙ гео-сервис. Теперь — РЕАЛЬНЫЙ: люди берутся из БД (Neon), а не из сида.
// Приватность: точные координаты никогда не покидают сервер; наружу — только
// фаззенные (planar Laplace) + k-анонимность по ячейке + ghost/whoCanSee.
import sql from "@/app/api/utils/sql";
import { haversine, MIN_K } from "@/lib/geo";
import { getUserId } from "@/app/api/utils/session";
import {
  aggregateLikeSignals,
  deriveSignals,
  emptyCounts,
} from "@/lib/reciprocalSignals";
import { bannedIdSet } from "@/app/api/utils/bans";

const RL = new Map();
function rateLimit(key, max = 30, windowMs = 60000) {
  const now = Date.now();
  const e = RL.get(key) || { n: 0, t: now };
  if (now - e.t > windowMs) {
    RL.set(key, { n: 1, t: now });
    return true;
  }
  if (e.n >= max) return false;
  e.n += 1;
  RL.set(key, e);
  return true;
}

export async function POST(request) {
  const ip = request.headers.get("x-forwarded-for") || "anon";
  if (!rateLimit(`geo:${ip}`)) {
    return Response.json(
      { error: "Слишком часто. Попробуйте позже." },
      { status: 429 },
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const { center, topic, ageMin, ageMax, radius } = body || {};
  if (
    !center ||
    typeof center.lat !== "number" ||
    typeof center.lng !== "number"
  ) {
    return Response.json({ error: "Нужен center {lat,lng}" }, { status: 400 });
  }

  const me = await getUserId(request);

  // area-of-retrieval > area-of-interest: тянем чуть шире, фильтруем после.
  const RETRIEVE_R = Math.min(20000, Math.max(300, Number(radius) || 6000));
  const dLat = RETRIEVE_R / 111320;
  const dLng =
    RETRIEVE_R /
    (111320 * Math.max(0.1, Math.cos((center.lat * Math.PI) / 180)));
  const minLat = center.lat - dLat;
  const maxLat = center.lat + dLat;
  const minLng = center.lng - dLng;
  const maxLng = center.lng + dLng;

  // Кому я уже мэтч — для whoCanSee='matches'.
  const matchIds = new Set();
  if (me) {
    const mrows = await sql`SELECT user_a, user_b FROM matches
      WHERE user_a = ${me} OR user_b = ${me}`;
    mrows.forEach((r) => matchIds.add(r.user_a === me ? r.user_b : r.user_a));
  }

  // Заблокированные (в обе стороны) — не показываем друг друга на карте.
  const blocked = new Set();
  if (me) {
    try {
      const brows = await sql`SELECT blocker_id, target_id FROM blocks
        WHERE blocker_id = ${me} OR target_id = ${me}`;
      brows.forEach((r) =>
        blocked.add(r.blocker_id === me ? r.target_id : r.blocker_id),
      );
    } catch {
      // таблица blocks может отсутствовать в preview без init — не падаем
    }
  }

  const rows = await sql`
    SELECT id, name, age, topic, interests, status, photo_url, trust_level, verified,
           ghost_mode, who_can_see, gradient, telegram_username, answers, fuzzed_lat, fuzzed_lng, cell,
           (extract(epoch from last_active) * 1000)::bigint AS last_active
    FROM profiles
    WHERE ghost_mode = false
      AND fuzzed_lat IS NOT NULL
      AND fuzzed_lat BETWEEN ${minLat} AND ${maxLat}
      AND fuzzed_lng BETWEEN ${minLng} AND ${maxLng}
      AND id <> ${me ?? ""}
  `;

  // Плотность ячеек (для k-анонимности на карте).
  const cellCount = {};
  rows.forEach((u) => {
    cellCount[u.cell] = (cellCount[u.cell] || 0) + 1;
  });

  let users = rows
    .filter((u) => u.who_can_see !== "matches" || matchIds.has(u.id))
    .map((u) => {
      const la = Number(u.last_active);
      return {
        id: u.id,
        name: u.name,
        age: u.age,
        topic: u.topic,
        interests: u.interests || [],
        answers: u.answers || {},
        status: u.status,
        photo: u.photo_url,
        lastActive: la,
        trustLevel: u.trust_level,
        verified: u.verified,
        gradient: u.gradient,
        telegramUsername: u.telegram_username || "",
        ghostMode: u.ghost_mode,
        fuzzedLat: u.fuzzed_lat,
        fuzzedLng: u.fuzzed_lng,
        distance: Math.round(
          haversine(center, { lat: u.fuzzed_lat, lng: u.fuzzed_lng }),
        ),
        online: Date.now() - la < 3.6e6,
        kAnon: (cellCount[u.cell] || 0) >= MIN_K,
      };
    })
    .filter((u) => u.distance <= RETRIEVE_R)
    .filter((u) => (topic && topic !== "all" ? u.topic === topic : true))
    .filter((u) => (ageMin ? u.age >= Number(ageMin) : true))
    .filter((u) => (ageMax ? u.age <= Number(ageMax) : true))
    .filter((u) => !blocked.has(u.id));

  // Забаненных не показываем в выдаче (с учётом истёкших временных банов).
  const banned = await bannedIdSet();
  if (banned.size) users = users.filter((u) => !banned.has(String(u.id)));

  // RECON: реципрокные сигналы из истории лайков (избирательность/перегрузка
  // кандидата + привлекательность зрителя). На масштабе это заменяется
  // материализованными per-user счётчиками; здесь — агрегат по набору id в радиусе.
  let viewerSignals = null;
  try {
    const ids = users.map((u) => u.id);
    if (me) ids.push(me);
    if (ids.length) {
      const likeRows = await sql`SELECT liker_id, target_id, action FROM likes
        WHERE liker_id = ANY(${ids}::text[]) OR target_id = ANY(${ids}::text[])`;
      const agg = aggregateLikeSignals(likeRows);
      users = users.map((u) => ({
        ...u,
        signals: deriveSignals(agg.get(u.id) || emptyCounts()),
      }));
      if (me) viewerSignals = deriveSignals(agg.get(me) || emptyCounts());
    }
  } catch (e) {
    // таблица likes может отсутствовать на старой БД — не валим карту
  }

  return Response.json({
    users,
    viewerSignals,
    minK: MIN_K,
    retrievedRadius: RETRIEVE_R,
    presence: {
      online: users.filter((u) => u.online).length,
      total: users.length,
    },
  });
}
