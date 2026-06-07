// Индикатор заряда друга — подпись-фишка Zenly/Bump/Blink ("battery level").
// Чистые помощники + чтение своего заряда через Battery Status API (где доступно).

export function clampLevel(level) {
  if (!Number.isFinite(level)) return null;
  return Math.max(0, Math.min(1, level));
}

export function batteryLabel(level) {
  const l = clampLevel(level);
  if (l == null) return null;
  return `${Math.round(l * 100)}%`;
}

// Тон для UI: 'danger' <=15%, 'warning' <=35%, иначе 'ok'.
export function batteryTone(level) {
  const l = clampLevel(level);
  if (l == null) return "muted";
  const p = l * 100;
  if (p <= 15) return "danger";
  if (p <= 35) return "warning";
  return "ok";
}

export function isLowBattery(level, threshold = 0.15) {
  const l = clampLevel(level);
  return l != null && l <= threshold;
}

export async function readOwnBattery() {
  try {
    if (typeof navigator !== "undefined" && navigator.getBattery) {
      const b = await navigator.getBattery();
      return { level: b.level, charging: b.charging };
    }
  } catch {
    /* noop */
  }
  return null;
}
