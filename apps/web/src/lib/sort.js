// Режимы сортировки кандидатов (референс Twinby/Tinder: ближе / совпадение / онлайн / новые).
// Применяется ПОСЛЕ applyAllFilters, поверх уже отфильтрованного списка.

export const SORT_MODES = [
  { id: "smart", label: "Умно" },
  { id: "near", label: "Ближе" },
  { id: "compat", label: "Совпадение" },
  { id: "online", label: "Онлайн" },
  { id: "new", label: "Новые" },
];

function compatOf(c) {
  if (Number.isFinite(c.compat)) return c.compat;
  return Math.round(((c.score) || 0) * 100);
}

export function sortCandidates(list = [], mode = "smart") {
  const arr = [...(list || [])];
  switch (mode) {
    case "near":
      return arr.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    case "compat":
      return arr.sort((a, b) => compatOf(b) - compatOf(a));
    case "online":
      return arr.sort((a, b) => (b.lastActive ?? 0) - (a.lastActive ?? 0));
    case "new":
      return arr.sort(
        (a, b) => (b.createdAt ?? b.joinedAt ?? 0) - (a.createdAt ?? a.joinedAt ?? 0),
      );
    case "smart":
    default:
      return arr.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }
}
