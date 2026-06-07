// Чистая логика действий над сообщением (TG-подобно): редактирование и удаление.
// Без побочных эффектов — легко покрывается тестами и переиспользуется сервером/клиентом.

const EDITABLE_KINDS = new Set(["text", "sticker"]);
// Как в Telegram: окно на редактирование — 48 часов.
export const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;

export function toMs(ts) {
  if (ts == null) return 0;
  if (typeof ts === "number") return ts;
  const t = Date.parse(ts);
  return Number.isFinite(t) ? t : 0;
}

// Править можно только свои текстовые/стикер-сообщения, не удалённые, в пределах окна.
export function canEditMessage(msg, nowMs = Date.now()) {
  if (!msg || msg.from !== "me") return false;
  if (msg.deletedForAll || msg.deleted) return false;
  if (!EDITABLE_KINDS.has(msg.kind || "text")) return false;
  const created = toMs(msg.ts);
  if (!created) return true; // оптимистичное сообщение без ts
  return nowMs - created <= EDIT_WINDOW_MS;
}

// «Удалить у всех» — только автор своего сообщения.
export function canDeleteForEveryone(msg) {
  return !!msg && msg.from === "me" && !(msg.deletedForAll || msg.deleted);
}

// «Удалить у себя» — любое сообщение в диалоге.
export function canDeleteForMe(msg) {
  return !!msg;
}

export function parseHiddenFor(raw) {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string" && raw.trim()) {
    try {
      const a = JSON.parse(raw);
      return Array.isArray(a) ? a.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

// Скрыто ли сообщение для конкретного юзера (строка БД или объект).
export function isHiddenForUser(row, userId) {
  if (!row) return false;
  if (row.deleted_for_all || row.deletedForAll) return true;
  return parseHiddenFor(row.deleted_for ?? row.deletedFor).includes(
    String(userId),
  );
}

// Добавить юзера в список «скрыто у себя» — возвращает JSON-строку для БД.
export function addHiddenFor(raw, userId) {
  const set = new Set(parseHiddenFor(raw));
  set.add(String(userId));
  return JSON.stringify([...set]);
}
