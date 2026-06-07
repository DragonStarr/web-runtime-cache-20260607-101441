// Хаптика (тактильная отдача) для веба через Vibration API.
// Референс: MDN Navigator.vibrate + web-haptics паттерн (короткий «success»-пульс,
// резче на «error»). Безопасно деградирует на десктопе/iOS и уважает prefers-reduced-motion.
// Фишка из Zenly: при отправке стикера телефон коротко вибрирует.

export const HAPTIC_PATTERNS = {
  tap: 10,
  light: 8,
  medium: 18,
  heavy: 35,
  success: [12, 40, 12],
  warning: [20, 60, 20],
  error: [40, 30, 40, 30, 40],
  like: [10, 20, 24],
  match: [16, 50, 16, 50, 40],
  sticker: [0, 22, 18, 22],
};

// Чистый помощник (тестируется офлайн): какой паттерн соответствует виду отдачи.
export function resolveHapticPattern(kind = "tap") {
  return Object.prototype.hasOwnProperty.call(HAPTIC_PATTERNS, kind)
    ? HAPTIC_PATTERNS[kind]
    : HAPTIC_PATTERNS.tap;
}

export function canVibrate() {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Вызвать тактильную отдачу. Возвращает true, если вибрация была запущена.
export function haptic(kind = "tap") {
  if (!canVibrate() || prefersReducedMotion()) return false;
  try {
    return navigator.vibrate(resolveHapticPattern(kind));
  } catch {
    return false;
  }
}

export function stopHaptics() {
  if (canVibrate()) {
    try {
      navigator.vibrate(0);
    } catch {
      /* noop */
    }
  }
}
