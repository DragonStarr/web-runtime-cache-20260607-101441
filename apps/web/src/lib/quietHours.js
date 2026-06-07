// Тихие часы (Do Not Disturb) для пушей — как в iOS/Telegram.
// Окно может переходить через полночь (например 23:00–08:00). Safety-уведомления всегда проходят.

export function inQuietHours(date, { startHour = 23, endHour = 8, enabled = true } = {}) {
  if (!enabled) return false;
  const h = date instanceof Date ? date.getHours() : new Date(date).getHours();
  if (startHour === endHour) return false;
  if (startHour < endHour) return h >= startHour && h < endHour;
  // окно через полночь
  return h >= startHour || h < endHour;
}

export function shouldNotify(kind, opts = {}) {
  if (kind === "safety") return true; // экстренные всегда
  const now = opts.now ? new Date(opts.now) : new Date();
  return !inQuietHours(now, opts);
}
