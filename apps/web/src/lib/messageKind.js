// Валидация и нормализация исходящего сообщения чата.
// Поддерживаемые типы: text / sticker / voice (голосовое) / circle (видео-кружок).
const MEDIA_KINDS = new Set(["voice", "circle"]);
const TEXTUAL_KINDS = new Set(["text", "sticker"]);

export function normalizeMessage({ text, kind, mediaUrl, durationMs } = {}) {
  // Медиа-сообщения (гс/кружок): текст необязателен (подпись), нужен mediaUrl.
  if (MEDIA_KINDS.has(kind)) {
    const url = (mediaUrl || "").toString().trim();
    if (!url) return { ok: false, error: "Нужен медиа-файл" };
    if (url.length > 4096)
      return { ok: false, error: "Слишком длинная ссылка" };
    const dur = Number(durationMs);
    return {
      ok: true,
      kind,
      value: (text || "").toString().trim().slice(0, 200),
      mediaUrl: url,
      durationMs: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 0,
    };
  }
  const safeKind = TEXTUAL_KINDS.has(kind) ? kind : "text";
  const value = (text || "").toString().trim();
  if (!value) return { ok: false, error: "Нужны matchId и text" };
  if (safeKind === "sticker" && value.length > 8) {
    return { ok: false, error: "Некорректный стикер" };
  }
  return { ok: true, value, kind: safeKind, mediaUrl: null, durationMs: 0 };
}
