// lib/stableRecommend.js
// Серверный батч-рекомендатель: соединяет реципрокный скоринг (matching.js)
// с устойчивым паросочетанием Гейла-Шепли (stableMatch.js).
// Источник логики: RECON reciprocal recommender + классический Gale-Shapley.
// Используется фоновым джобом «подборки дня» — делает stableMatch.js реально
// задействованным, а не висящей библиотекой.
import { reciprocalScore } from "./matching.js";
import { galeShapley } from "./stableMatch.js";

// Строит списки предпочтений каждого пользователя по реципрокному скору
// (вероятность взаимного лайка), затем возвращает устойчивые пары без
// блокирующих пар. Реципрокность двунаправленная, поэтому списки предпочтений
// симметрично используются и как proposers, и как receivers.
export function buildPreferences(pool, now = Date.now()) {
  const prefs = {};
  for (const u of pool) {
    const scored = pool
      .filter((c) => c.id !== u.id)
      .map((c) => ({ id: c.id, s: reciprocalScore(u, c, now) }))
      .sort((a, b) => b.s - a.s);
    prefs[u.id] = scored.map((x) => x.id);
  }
  return prefs;
}

export function recommendStableMatches(pool, opts = {}) {
  const now = opts.now ?? Date.now();
  const prefs = buildPreferences(pool, now);
  const { pairs, engaged } = galeShapley(prefs, prefs);
  return { pairs, engaged, prefs };
}
