// Лайки и ВЗАИМНЫЕ мэтчи (без фейка). like/skip пишутся в БД; мэтч создаётся
// только когда обе стороны поставили like.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { isUserBanned } from "@/app/api/utils/bans";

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

  const { targetId, action } = body || {};
  if (!targetId || (action !== "like" && action !== "skip")) {
    return Response.json(
      { error: "Нужны targetId и action (like|skip)" },
      { status: 400 },
    );
  }
  if (targetId === me) {
    return Response.json({ error: "Нельзя лайкать себя" }, { status: 400 });
  }
  // Забаненный не может лайкать/свайпать.
  if (await isUserBanned(me)) {
    return Response.json({ error: "Аккаунт заблокирован" }, { status: 403 });
  }

  await sql`
    INSERT INTO likes (liker_id, target_id, action)
    VALUES (${me}, ${targetId}, ${action})
    ON CONFLICT (liker_id, target_id)
    DO UPDATE SET action = EXCLUDED.action, created_at = now()
  `;

  if (action !== "like") return Response.json({ match: false });

  const recip = await sql`SELECT 1 FROM likes
    WHERE liker_id = ${targetId} AND target_id = ${me} AND action = 'like' LIMIT 1`;
  if (!recip.length) return Response.json({ match: false });

  const mid = makeMatchId(me, targetId);
  const [a, b] = [me, targetId].sort();
  await sql`INSERT INTO matches (id, user_a, user_b) VALUES (${mid}, ${a}, ${b})
    ON CONFLICT (id) DO NOTHING`;

  return Response.json({ match: true, matchId: mid });
}

// Откат последнего лайка/скипа (rewind). Нельзя откатить уже состоявшийся мэтч.
export async function DELETE(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { targetId } = body || {};
  if (!targetId)
    return Response.json({ error: "Нужен targetId" }, { status: 400 });

  const mid = makeMatchId(me, targetId);
  const m = await sql`SELECT 1 FROM matches WHERE id = ${mid} LIMIT 1`;
  if (m.length)
    return Response.json({ error: "Мэтч уже состоялся" }, { status: 409 });

  await sql`DELETE FROM likes WHERE liker_id = ${me} AND target_id = ${targetId}`;
  return Response.json({ ok: true });
}
