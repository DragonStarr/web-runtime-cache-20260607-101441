// Список мэтчей текущего пользователя + профиль партнёра + последнее сообщение.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";

export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ matches: [] });

  const rows = await sql`
    SELECT m.id AS match_id,
      CASE WHEN m.user_a = ${me} THEN m.user_b ELSE m.user_a END AS partner_id,
      m.created_at
    FROM matches m
    WHERE m.user_a = ${me} OR m.user_b = ${me}
    ORDER BY m.created_at DESC
  `;
  if (!rows.length) return Response.json({ matches: [] });

  const partnerIds = rows.map((r) => r.partner_id);
  const matchKeys = rows.map((r) => r.match_id);

  const profs = await sql`SELECT id, name, age, topic, interests, status, trust_level,
      verified, gradient, photo_url, telegram_username
    FROM profiles WHERE id = ANY(${partnerIds}::text[])`;
  const byId = Object.fromEntries(profs.map((p) => [p.id, p]));

  const lastMsgs = await sql`
    SELECT DISTINCT ON (match_id) match_id, text, created_at, sender_id
    FROM messages WHERE match_id = ANY(${matchKeys}::text[])
    ORDER BY match_id, created_at DESC
  `;
  const lastByMatch = Object.fromEntries(lastMsgs.map((m) => [m.match_id, m]));

  const matches = rows.map((r) => {
    const p = byId[r.partner_id] || {};
    const lm = lastByMatch[r.match_id];
    return {
      matchId: r.match_id,
      id: r.partner_id,
      name: p.name,
      age: p.age,
      topic: p.topic,
      interests: p.interests || [],
      status: p.status,
      trustLevel: p.trust_level,
      verified: p.verified,
      gradient: p.gradient,
      photo: p.photo_url,
      telegramUsername: p.telegram_username || "",
      lastMessage: lm
        ? { text: lm.text, ts: lm.created_at, mine: lm.sender_id === me }
        : null,
    };
  });

  return Response.json({ matches });
}

// POST {action:'unmatch', matchId} — расцепить мэтч и удалить переписку.
export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { action, matchId } = body || {};
  if (action === "unmatch" && matchId) {
    await sql`DELETE FROM matches WHERE id = ${matchId} AND (user_a = ${me} OR user_b = ${me})`;
    await sql`DELETE FROM messages WHERE match_id = ${matchId}`;
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}
