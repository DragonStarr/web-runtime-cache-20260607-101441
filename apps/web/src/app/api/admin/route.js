// Админ-модерация: очередь жалоб (по ЧИСЛУ РАЗНЫХ репортёров — анти-«бан-бомбинг»),
// бан/разбан (в т.ч. временный), resolve жалоб. Доступ только по whitelist ADMIN_IDS.
// REFERENCE (июнь 2026): UznetDev/Aiogram-Bot-Template (admin panel), NACBots/BroadcastBot
// (ban/unban + очередь), OWASP API Top-10 (серверная проверка роли, не «залогинен»).
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { isAdmin, parseAdminIds, AUTO_BAN_THRESHOLD } from "@/lib/admin";

async function requireAdmin(request) {
  const me = await getUserId(request);
  if (!me) return { error: "Не авторизован", status: 401 };
  if (!isAdmin(me, parseAdminIds(process.env.ADMIN_IDS))) {
    return { error: "Нет доступа", status: 403 };
  }
  return { me };
}

// GET — очередь модерации + список банов + сводка.
export async function GET(request) {
  const gate = await requireAdmin(request);
  if (gate.error)
    return Response.json({ error: gate.error }, { status: gate.status });

  // Очередь: ГРУППИРУЕМ по цели, считаем РАЗНЫХ репортёров (не сырые жалобы),
  // чтобы один спамер не мог «забанить» кого угодно повторными жалобами.
  let queue = [];
  try {
    queue = await sql`
      SELECT r.target_id,
             p.name AS name,
             count(DISTINCT r.reporter_id)::int AS reporters,
             count(*)::int AS total,
             max(r.created_at) AS last_at,
             (array_agg(DISTINCT r.reason) FILTER (WHERE r.reason IS NOT NULL))[1:3] AS reasons,
             (b.user_id IS NOT NULL) AS banned
      FROM reports r
      LEFT JOIN profiles p ON p.id = r.target_id
      LEFT JOIN bans b ON b.user_id = r.target_id
        AND (b.until IS NULL OR b.until > now())
      WHERE r.status = 'open'
      GROUP BY r.target_id, p.name, b.user_id
      ORDER BY reporters DESC, last_at DESC
      LIMIT 100`;
  } catch {
    queue = [];
  }

  let bans = [];
  try {
    bans = await sql`
      SELECT b.user_id, b.reason, b.by_admin, b.created_at, b.until,
             p.name AS name
      FROM bans b
      LEFT JOIN profiles p ON p.id = b.user_id
      WHERE b.until IS NULL OR b.until > now()
      ORDER BY b.created_at DESC
      LIMIT 100`;
  } catch {
    bans = [];
  }

  let stats = { total: 0, banned: 0, openReports: 0, flagged: 0 };
  try {
    const t = await sql`SELECT count(*)::int AS n FROM profiles`;
    const bn = await sql`SELECT count(*)::int AS n FROM bans
      WHERE until IS NULL OR until > now()`;
    const op =
      await sql`SELECT count(*)::int AS n FROM reports WHERE status = 'open'`;
    stats = {
      total: t[0]?.n || 0,
      banned: bn[0]?.n || 0,
      openReports: op[0]?.n || 0,
      flagged: queue.filter((q) => q.reporters >= AUTO_BAN_THRESHOLD).length,
    };
  } catch {
    // оставляем нули
  }

  return Response.json({
    queue,
    bans,
    stats,
    autoBanThreshold: AUTO_BAN_THRESHOLD,
  });
}

// POST — действия админа: ban | unban | resolve.
export async function POST(request) {
  const gate = await requireAdmin(request);
  if (gate.error)
    return Response.json({ error: gate.error }, { status: gate.status });
  const me = gate.me;

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { action, targetId, reason, days } = body || {};
  if (!targetId)
    return Response.json({ error: "Нужен targetId" }, { status: 400 });
  if (String(targetId) === String(me))
    return Response.json({ error: "Нельзя банить себя" }, { status: 400 });

  if (action === "ban") {
    // Временный бан если передан days>0, иначе перманентный.
    const d = Number(days);
    const until =
      Number.isFinite(d) && d > 0
        ? new Date(Date.now() + d * 86400000).toISOString()
        : null;
    await sql`
      INSERT INTO bans (user_id, reason, by_admin, until)
      VALUES (${String(targetId)}, ${reason ?? null}, ${String(me)}, ${until})
      ON CONFLICT (user_id) DO UPDATE
        SET reason = EXCLUDED.reason,
            by_admin = EXCLUDED.by_admin,
            created_at = now(),
            until = EXCLUDED.until`;
    // Бан закрывает все открытые жалобы на этого пользователя.
    await sql`UPDATE reports SET status = 'resolved'
      WHERE target_id = ${String(targetId)} AND status = 'open'`;
    return Response.json({ ok: true, banned: String(targetId), until });
  }

  if (action === "unban") {
    await sql`DELETE FROM bans WHERE user_id = ${String(targetId)}`;
    return Response.json({ ok: true, unbanned: String(targetId) });
  }

  if (action === "resolve") {
    await sql`UPDATE reports SET status = 'resolved'
      WHERE target_id = ${String(targetId)} AND status = 'open'`;
    return Response.json({ ok: true, resolved: String(targetId) });
  }

  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}
