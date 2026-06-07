// Мультифильтр «по всем направлениям»: возраст, радиус, тема, обязательные
// интересы, только проверенные, только онлайн, минимальный % совместимости.
// Композиция поверх rankCandidates (он уже даёт self/ghost/age/topic/radius/verified + score).
// Референс: Twinby/Tinder — наборы фильтров; формулы и связка наши.
import { rankCandidates } from "./matching.js";
import { compatibilityPercent, sharedInterests } from "./features.js";

// Возвращает отранжированный список с полем compat (0..100), отфильтрованный по всем осям.
export function applyAllFilters(viewer, candidates = [], filters = {}, { now = Date.now() } = {}) {
  const {
    topic,
    radius,
    ageMin = 18,
    ageMax = 99,
    interests = [],
    verifiedOnly = false,
    onlineRecently = false,
    minCompatibility = 0,
  } = filters || {};

  // Базовое ранжирование + жёсткие фильтры (self/ghost/age/topic/radius/verified).
  const ranked = rankCandidates(viewer, candidates, {
    topic,
    maxRadiusM: radius,
    ageMin,
    ageMax,
    verifiedOnly,
    now,
  });

  return ranked
    .map((c) => ({ ...c, compat: compatibilityPercent(c.score) }))
    .filter((c) =>
      interests && interests.length
        ? sharedInterests(interests, c.interests).length > 0
        : true,
    )
    .filter((c) =>
      onlineRecently
        ? typeof c.lastActive === "number" && now - c.lastActive <= 24 * 3.6e6
        : true,
    )
    .filter((c) => (minCompatibility ? c.compat >= minCompatibility : true));
}
