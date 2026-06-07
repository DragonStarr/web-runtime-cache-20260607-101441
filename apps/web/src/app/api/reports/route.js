// Жалобы → очередь модерации. Пишется в БД со статусом open; rate-limit на пользователя.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { isAdmin, parseAdminIds } from "@/lib/admin";

const RL = new Map();
function rateLimit(key, max = 10, windowMs = 60000) {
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

// GET — очередь модерации: открытые жалобы, сгруппированные по объекту.
// ДОСТУП ТОЛЬКО АДМИНАМ (раньше очередь видел любой залогиненный — утечка).
// Считаем РАЗНЫХ репортёров (анти-«бан-бомбинг»), а не сырые жалобы.
export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  if (!isAdmin(me, parseAdminIds(process.env.ADMIN_IDS))) {
    return Response.json({ error: "Нет доступа" }, { status: 403 });
  }
  const rows = await sql`
    SELECT target_id,
           (SELECT name FROM profiles WHERE id = reports.target_id) AS name,
           count(DISTINCT reporter_id)::int AS reporters,
           count(*)::int AS total,
           max(created_at) AS last_at,
           (array_agg(DISTINCT reason) FILTER (WHERE reason IS NOT NULL))[1:3] AS reasons
    FROM reports
    WHERE status = 'open'
    GROUP BY target_id
    ORDER BY reporters DESC, last_at DESC
    LIMIT 50`;
  return Response.json({ queue: rows });
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  if (!rateLimit(`report:${me}`)) {
    return Response.json({ error: "Слишком часто." }, { status: 429 });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { targetId, reason, action } = body || {};
  // resolve — только админ (раньше любой мог закрывать чужие жалобы).
  if (action === "resolve" && targetId) {
    if (!isAdmin(me, parseAdminIds(process.env.ADMIN_IDS))) {
      return Response.json({ error: "Нет доступа" }, { status: 403 });
    }
    await sql`UPDATE reports SET status = 'resolved'
      WHERE target_id = ${targetId} AND status = 'open'`;
    return Response.json({ ok: true, resolved: targetId });
  }
  if (!targetId)
    return Response.json({ error: "Нужен targetId" }, { status: 400 });
  if (String(targetId) === String(me))
    return Response.json(
      { error: "Нельзя пожаловаться на себя" },
      { status: 400 },
    );

  // ON CONFLICT по частичному индексу: повторная жалоба от того же репортёра не плодит дубли.
  await sql`INSERT INTO reports (reporter_id, target_id, reason, status)
    VALUES (${me}, ${targetId}, ${reason ?? null}, 'open')
    ON CONFLICT (reporter_id, target_id) WHERE status = 'open' DO NOTHING`;
  const cnt = await sql`SELECT count(*)::int AS n FROM reports
    WHERE target_id = ${targetId} AND status = 'open'`;
  return Response.json({ ok: true, reports: cnt[0].n });
}
