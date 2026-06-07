// Presence-сервис «кто рядом сейчас» (P2 карта presence).
// POST: heartbeat (обновить своё присутствие) + вернуть онлайн-ячейки рядом.
// Приватность: точные координаты никогда не покидают сервер — храним только
// fuzzed (planar Laplace) + ячейку; наружу — агрегат по ячейкам с k-анонимностью.
// На миллионы: замена на Redis GEOSEARCH + TTL (ZADD score=now, ZREMRANGEBYSCORE) — SEAM.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { MIN_K } from "@/lib/geo";
import {
  aggregatePresenceByCell,
  normalizeHeartbeatCenter,
  PRESENCE_TTL_MS,
} from "@/lib/presence";
import { bannedIdSet } from "@/app/api/utils/bans";
import { isEnabled } from "@/lib/featureFlags";

const RL = new Map();
function rateLimit(key, max = 60, windowMs = 60000) {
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
  if (!rateLimit(`presence:${ip}`)) {
    return Response.json(
      { error: "Слишком часто. Попробуйте позже." },
      { status: 429 },
    );
  }

  const me = await getUserId(request);
  if (!me) {
    return Response.json({ error: "Нужна авторизация" }, { status: 401 });
  }

  // Kill-switch: фичу можно выключить без редеплоя (FLAG_PRESENCE_MAP=off).
  if (!isEnabled("presence_map", { userId: me })) {
    return Response.json({ cells: [], disabled: true });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { center, radius } = body || {};
  const heartbeatCenter = normalizeHeartbeatCenter(center);
  if (!heartbeatCenter) {
    return Response.json({ error: "Нужен center {lat,lng}" }, { status: 400 });
  }

  // Heartbeat receives the client-stable fuzzed center. Re-fuzzing each request
  // leaks the real point through averaging, so the server stores the submitted
  // fuzzed point and its cell only.
  const fz = { lat: heartbeatCenter.lat, lng: heartbeatCenter.lng };
  const cell = heartbeatCenter.cell;
  try {
    await sql`
      INSERT INTO presence (user_id, fuzzed_lat, fuzzed_lng, cell, last_seen)
      VALUES (${me}, ${fz.lat}, ${fz.lng}, ${cell}, now())
      ON CONFLICT (user_id) DO UPDATE
        SET fuzzed_lat = EXCLUDED.fuzzed_lat,
            fuzzed_lng = EXCLUDED.fuzzed_lng,
            cell = EXCLUDED.cell,
            last_seen = now()`;
  } catch {
    // таблица presence может отсутствовать в preview без init — не падаем
  }

  // Окно выборки вокруг центра.
  const R = Math.min(20000, Math.max(300, Number(radius) || 6000));
  const dLat = R / 111320;
  const dLng =
    R / (111320 * Math.max(0.1, Math.cos((fz.lat * Math.PI) / 180)));

  let rows = [];
  try {
    rows = await sql`
      SELECT user_id, fuzzed_lat AS lat, fuzzed_lng AS lng,
             (extract(epoch from last_seen) * 1000)::bigint AS last_seen
      FROM presence
      WHERE last_seen > now() - interval '75 seconds'
        AND fuzzed_lat BETWEEN ${fz.lat - dLat} AND ${fz.lat + dLat}
        AND fuzzed_lng BETWEEN ${fz.lng - dLng} AND ${fz.lng + dLng}
        AND user_id <> ${me}`;
  } catch {
    rows = [];
  }

  // Забаненных не показываем.
  const banned = await bannedIdSet();
  const entries = rows
    .filter((r) => !banned.has(String(r.user_id)))
    .map((r) => ({
      userId: r.user_id,
      lat: Number(r.lat),
      lng: Number(r.lng),
      lastSeen: Number(r.last_seen),
    }));

  const cells = aggregatePresenceByCell(entries, { minK: MIN_K });
  const onlineNearby = entries.length;

  return Response.json({
    cells,
    onlineNearby,
    minK: MIN_K,
    ttlMs: PRESENCE_TTL_MS,
  });
}
