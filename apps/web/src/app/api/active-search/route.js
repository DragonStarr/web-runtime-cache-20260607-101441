// «Активный поиск» (таксишный бродкаст). Логика валидации/смягчения/подбора
// аудитории — в lib/activeSearch.js (покрыто held-out тестами). Здесь — только I/O и БД.
// Гео: храним И рассылаем только фаззи-коорды (planar Laplace), дистанция — зоной.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import {
  buildBroadcast,
  matchesAudience,
  notificationFor,
  ACTIVE_TOPIC_IDS,
} from "@/lib/activeSearch";
import { haversine } from "@/lib/geo";

async function loadMe(meId) {
  const r = await sql`SELECT id, name, age, gender, active_topics, fuzzed_lat, fuzzed_lng
    FROM profiles WHERE id = ${meId} LIMIT 1`;
  return r[0] || null;
}

async function blockedSet(meId) {
  // Скрываем в обе стороны: кого я заблокировал + кто заблокировал меня.
  const r = await sql`SELECT target_id AS id FROM blocks WHERE blocker_id = ${meId}
    UNION SELECT blocker_id AS id FROM blocks WHERE target_id = ${meId}`;
  return r.map((x) => x.id);
}

// GET — входящие активные поиски для меня (по моим подпискам + фильтр инициатора).
export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ items: [] });
  if (!process.env.DATABASE_URL) return Response.json({ items: [] });
  try {
    const meProfile = await loadMe(me);
    if (!meProfile) return Response.json({ items: [] });
    const blocked = await blockedSet(me);
    const recipient = {
      id: meProfile.id,
      age: meProfile.age,
      gender: meProfile.gender,
      activeTopics: Array.isArray(meProfile.active_topics) ? meProfile.active_topics : [],
      fuzzedLoc:
        meProfile.fuzzed_lat != null
          ? { lat: meProfile.fuzzed_lat, lng: meProfile.fuzzed_lng }
          : null,
      blockedIds: blocked,
    };
    const rows = await sql`SELECT * FROM active_searches
      WHERE expires_at > now() ORDER BY created_at DESC LIMIT 200`;
    const now = Date.now();
    const items = [];
    for (const row of rows) {
      const bc = {
        id: Number(row.id),
        initiatorId: row.initiator_id,
        initiatorName: row.initiator_name,
        initiatorGender: row.initiator_gender,
        initiatorAge: row.initiator_age,
        topic: row.topic,
        text: row.text,
        audience: row.audience || {},
        initiatorLoc:
          row.init_lat != null ? { lat: row.init_lat, lng: row.init_lng } : null,
        createdAt: new Date(row.created_at).getTime(),
        expiresAt: new Date(row.expires_at).getTime(),
      };
      if (!matchesAudience(recipient, bc, { now })) continue;
      const d =
        bc.initiatorLoc && recipient.fuzzedLoc
          ? haversine(bc.initiatorLoc, recipient.fuzzedLoc)
          : null;
      items.push({
        id: bc.id,
        initiatorId: bc.initiatorId,
        topic: bc.topic,
        text: bc.text,
        notification: notificationFor(bc, d),
        createdAt: bc.createdAt,
      });
    }
    return Response.json({ items });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { status: 500 });
  }
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  if (!process.env.DATABASE_URL) {
    return Response.json({ error: "Нет DATABASE_URL" }, { status: 500 });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const action = body?.action || "start";

  try {
    if (action === "subscribe") {
      // Включить/выключить активный поиск по темам (кому приходят уведы).
      const topics = Array.isArray(body.topics)
        ? body.topics.filter((t) => ACTIVE_TOPIC_IDS.includes(t))
        : [];
      await sql`UPDATE profiles SET active_topics = ${JSON.stringify(topics)}::jsonb
        WHERE id = ${me}`;
      return Response.json({ ok: true, topics });
    }

    if (action === "stop") {
      await sql`DELETE FROM active_searches WHERE initiator_id = ${me}`;
      return Response.json({ ok: true });
    }

    if (action === "respond") {
      // Отклик: создаём лайк → если взаимно, мэтч и чат (переиспользуем likes-логику на клиенте).
      const targetId = body.initiatorId;
      if (!targetId) return Response.json({ error: "Нужен initiatorId" }, { status: 400 });
      return Response.json({ ok: true, openWith: targetId });
    }

    // action === "start"
    const meProfile = await loadMe(me);
    if (!meProfile) return Response.json({ error: "Нет профиля" }, { status: 400 });
    if (meProfile.fuzzed_lat == null) {
      return Response.json({ error: "Включите геолокацию, чтобы запустить поиск" }, { status: 400 });
    }
    const built = buildBroadcast({
      initiator: {
        id: meProfile.id,
        name: meProfile.name,
        age: meProfile.age,
        gender: meProfile.gender,
      },
      topic: body.topic,
      text: body.text,
      audience: body.audience || {},
    });
    if (!built.ok) return Response.json({ error: built.reason }, { status: 400 });
    const b = built.broadcast;
    const cell = meProfile.cell || null;
    const r = await sql`INSERT INTO active_searches
      (initiator_id, initiator_name, initiator_gender, initiator_age, topic, text,
       audience, init_lat, init_lng, cell, expires_at)
      VALUES (${b.initiatorId}, ${b.initiatorName}, ${b.initiatorGender}, ${b.initiatorAge},
        ${b.topic}, ${b.text}, ${JSON.stringify(b.audience)}::jsonb,
        ${meProfile.fuzzed_lat}, ${meProfile.fuzzed_lng}, ${cell},
        to_timestamp(${b.expiresAt / 1000}))
      RETURNING id`;
    // РЕФЕРЕНС рассылки в реалтайм: Postgres NOTIFY → WebSocket-бридж / push.
    // Здесь получатели забирают бродкаст через GET (поллинг) — MVP-вариант.
    return Response.json({ ok: true, id: Number(r[0].id), expiresAt: b.expiresAt });
  } catch (e) {
    return Response.json({ error: String(e?.message || e) }, { status: 500 });
  }
}
