// Реальная серверная валидация Telegram Mini App initData (заглушки больше нет).
// POST { initData } -> проверяет подпись HMAC-SHA256 и апсертит профиль.
// BOT_TOKEN — в Secrets (TELEGRAM_BOT_TOKEN). Выдача сессионной куки — слой платформы.
import sql from "@/app/api/utils/sql";
import { validateInitData } from "@/lib/auth";
import { normalizeTelegramUsername } from "@/lib/contact";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const initData = body?.initData;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return Response.json({ error: "Сервер не настроен: нет TELEGRAM_BOT_TOKEN" }, { status: 500 });
  }
  const res = validateInitData(initData, token, { maxAgeSeconds: 86400 });
  if (!res.ok) return Response.json({ ok: false, reason: res.reason }, { status: 401 });

  const u = res.user || {};
  const id = u.id ? "tg:" + u.id : null;
  if (!id) return Response.json({ ok: false, reason: "no_user" }, { status: 401 });
  const telegramUsername = normalizeTelegramUsername(u.username || "");

  await sql`INSERT INTO profiles (id, name, telegram_username)
    VALUES (${id}, ${u.first_name || ""}, ${telegramUsername || null})
    ON CONFLICT (id) DO UPDATE SET
      telegram_username = COALESCE(EXCLUDED.telegram_username, profiles.telegram_username),
      last_active = now()`;
  return Response.json({ ok: true, userId: id, user: u });
}
