// Локальный mute-лист ключевых слов для ленты: юзер прячет нежелательные темы.
// Отвечает на частую жалобу аналогов «не могу скрыть спам/рекламу/политику».

export function normalizeWord(w) {
  return String(w || "").trim().toLowerCase();
}

export function parseMuteInput(input) {
  return [
    ...new Set(
      String(input || "")
        .split(/[,\n]/)
        .map(normalizeWord)
        .filter(Boolean),
    ),
  ];
}

export function isMuted(text, muteList = []) {
  const t = String(text || "").toLowerCase();
  return (muteList || []).some((w) => {
    const n = normalizeWord(w);
    return n && t.includes(n);
  });
}

export function filterMuted(posts = [], muteList = [], getText = (p) => p.text) {
  if (!muteList || !muteList.length) return posts || [];
  return (posts || []).filter((p) => !isMuted(getText(p), muteList));
}
