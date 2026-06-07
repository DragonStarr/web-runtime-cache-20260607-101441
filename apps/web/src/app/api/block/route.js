// Блокировки. POST {action:'block'|'unblock', targetId}.
// Блок также расцепляет существующий мэтч и чистит лайки между пользователями.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";

function makeMatchId(a, b) {
  return [a, b].sort().join(":");
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const { targetId, action = "block" } = body || {};
  if (!targetId) return Response.json({ error: "Нужен targetId" }, { status: 400 });
  if (targetId === me) return Response.json({ error: "Нельзя блокировать себя" }, { status: 400 });

  if (action === "unblock") {
    await sql`DELETE FROM blocks WHERE blocker_id = ${me} AND target_id = ${targetId}`;
    return Response.json({ ok: true, blocked: false });
  }

  await sql`INSERT INTO blocks (blocker_id, target_id) VALUES (${me}, ${targetId})
    ON CONFLICT DO NOTHING`;

  // Расцепляем мэтч и чистим переписку + лайки в обе стороны.
  const mid = makeMatchId(me, targetId);
  await sql`DELETE FROM matches WHERE id = ${mid}`;
  await sql`DELETE FROM messages WHERE match_id = ${mid}`;
  await sql`DELETE FROM likes WHERE (liker_id = ${me} AND target_id = ${targetId})
    OR (liker_id = ${targetId} AND target_id = ${me})`;

  return Response.json({ ok: true, blocked: true });
}
