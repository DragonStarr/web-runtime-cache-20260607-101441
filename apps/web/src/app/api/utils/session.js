// Серверный хелпер авторизации. Берём id текущего пользователя из JWT Auth.js
// (тот же механизм, что и /api/auth/token).
import { getToken } from "@auth/core/jwt";

export async function getUserId(request) {
  try {
    const isSecure = process.env.AUTH_URL?.startsWith("https") ?? false;
    const jwt = await getToken({
      req: request,
      secret: process.env.AUTH_SECRET,
      secureCookie: isSecure,
    });
    if (jwt?.sub) return jwt.sub;
  } catch {
    // нет сессии — падать не нужно
  }
  // ДЕМО-ФОЛБЭК — ТОЛЬКО вне прода. Без этой проверки любой мог бы
  // прислать заголовок x-demo-user:<чужой id> и выдать себя за другого (IDOR).
  // В проде выставь DISABLE_DEMO_AUTH=true ИЛИ NODE_ENV=production — фолбэк выкл.
  const demoAllowed =
    process.env.DISABLE_DEMO_AUTH !== "true" &&
    process.env.NODE_ENV !== "production";
  if (request && demoAllowed) {
    try {
      const demo = request.headers.get("x-demo-user");
      if (demo) return demo;
      const u = new URL(request.url);
      const q = u.searchParams.get("demo");
      if (q) return q;
    } catch {
      // ignore
    }
  }
  return null;
}

export default getUserId;
