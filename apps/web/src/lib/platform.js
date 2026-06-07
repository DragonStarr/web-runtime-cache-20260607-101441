// Платформенная абстракция (двойная дистрибуция): одно ядро → адаптеры
// Telegram Mini App (TMA) и VK Mini Apps. Референс: telegram-apps SDK + @vkontakte/vk-bridge.
// Чистая детекция (тестируется), источник initData и хаптика унифицированы.
export const PLATFORM = { TELEGRAM: "telegram", VK: "vk", WEB: "web" };

// Детекция по window/URL. Принимает явный env для тестов (без глобалов).
export function detectPlatform(env = {}) {
  const w = env.window ?? (typeof window !== "undefined" ? window : undefined);
  const search = env.search ?? (w && w.location ? w.location.search : "") ?? "";
  const hash = env.hash ?? (w && w.location ? w.location.hash : "") ?? "";
  // VK Mini Apps прокидывает vk_app_id и подпись в query/hash.
  if (/[?&#]vk_app_id=/.test(search) || /[?&#]vk_app_id=/.test(hash))
    return PLATFORM.VK;
  if (w && w.vkBridge) return PLATFORM.VK;
  // Telegram WebApp SDK кладёт Telegram.WebApp + initData.
  const tg = (w && w.Telegram && w.Telegram.WebApp) || env.telegramWebApp;
  if (tg && (tg.initData || tg.initDataUnsafe)) return PLATFORM.TELEGRAM;
  return PLATFORM.WEB;
}

// Единый источник launch-параметров для бэкенд-валидации.
export function getLaunchParams(env = {}) {
  const platform = env.platform ?? detectPlatform(env);
  const w = env.window ?? (typeof window !== "undefined" ? window : undefined);
  if (platform === PLATFORM.TELEGRAM) {
    const tg =
      (w && w.Telegram && w.Telegram.WebApp) || env.telegramWebApp || {};
    const raw = tg.initData || "";
    return { platform, initData: raw, raw };
  }
  if (platform === PLATFORM.VK) {
    const search =
      env.search ?? (w && w.location ? w.location.search : "") ?? "";
    const raw = String(search).replace(/^\?/, "");
    return { platform, initData: raw, raw };
  }
  return { platform, initData: "", raw: "" };
}

// Унифицированная хаптика: VK Bridge taptic vs Vibration API (lib/haptics).
// Возвращает true, если сработал VK-мост; иначе false (вызывающий фоллбэкит на haptic()).
export function platformHaptic(kind, env = {}) {
  const platform = env.platform ?? detectPlatform(env);
  const w = env.window ?? (typeof window !== "undefined" ? window : undefined);
  if (
    platform === PLATFORM.VK &&
    w &&
    w.vkBridge &&
    typeof w.vkBridge.send === "function"
  ) {
    const notif = { success: "success", warning: "warning", error: "error" };
    try {
      if (notif[kind]) {
        w.vkBridge.send("VKWebAppTapticNotificationOccurred", {
          type: notif[kind],
        });
      } else {
        w.vkBridge.send("VKWebAppTapticImpactOccurred", { style: "light" });
      }
      return true;
    } catch {
      return false;
    }
  }
  return false; // на TMA/web вызывающий использует lib/haptics (Vibration API)
}
