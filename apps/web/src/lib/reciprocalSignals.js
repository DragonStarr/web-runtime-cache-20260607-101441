// lib/reciprocalSignals.js
// РЕЦИПРОКНЫЕ сигналы из наблюдаемой истории лайков (RECON reciprocal recommender).
// Референс: Pizzato et al. «Reciprocal Recommender System for Online Dating» +
// репо asinghvi92/Dating-Recommendation-System. Логика: кандидат полезен, только
// если он ВЕРОЯТНО ответит взаимностью. Помимо контентного сходства учитываем:
//  - acceptance: насколько кандидат вообще лайкает в ответ (либеральность);
//  - subscription penalty: перегруженные входящими лайками «звёзды» — ниже маржинальная
//    взаимность для нового суитора (RECON: не рекомендовать всем подряд);
//  - popularity зрителя: привлекательный зритель чаще получает взаимный лайк.
// Чистый модуль без БД (агрегаты приходят из роута), покрыт held-out тестами.

// Сглаживание Лапласа: холодный старт и деление на ноль → нейтральные 0.5.
const A = 1; // псевдо-успехи
const B = 1; // псевдо-провалы

function smoothRate(success, total) {
  return (success + A) / (total + A + B);
}

export function emptyCounts() {
  return { inLikes: 0, inSeen: 0, outLikes: 0, outSeen: 0 };
}

// rows: [{ liker_id, target_id, action }] (action: 'like' | 'skip')
export function aggregateLikeSignals(rows = []) {
  const map = new Map();
  const ensure = (id) => {
    if (!map.has(id)) map.set(id, emptyCounts());
    return map.get(id);
  };
  for (const r of rows) {
    if (!r || !r.liker_id || !r.target_id) continue;
    const liked = r.action === "like";
    const out = ensure(r.liker_id);
    out.outSeen += 1;
    if (liked) out.outLikes += 1;
    const inc = ensure(r.target_id);
    inc.inSeen += 1;
    if (liked) inc.inLikes += 1;
  }
  return map;
}

// Производные сигналы пользователя в диапазоне (0,1).
export function deriveSignals(counts = emptyCounts()) {
  const popularity = smoothRate(counts.inLikes, counts.inSeen); // насколько желанен
  const acceptance = smoothRate(counts.outLikes, counts.outSeen); // как охотно лайкает в ответ
  const selectivity = 1 - acceptance; // как придирчив
  return {
    popularity,
    acceptance,
    selectivity,
    inLikes: counts.inLikes,
    inSeen: counts.inSeen,
  };
}

// Перегрузка кандидата: чем больше входящих лайков, тем ниже маржинальная
// взаимность для нового зрителя (RECON: не рекомендовать «звёзд» всем).
export function subscriptionPenalty(candidateSig, k = 0.02) {
  const inLikes = candidateSig?.inLikes ?? 0;
  return 1 / (1 + k * inLikes); // (0,1]
}

// Вероятность, что кандидат ответит взаимностью зрителю ∈ (0,1].
export function reciprocalAvailability(viewerSig, candidateSig) {
  if (!viewerSig || !candidateSig) return 0.5;
  const base = candidateSig.acceptance; // как часто кандидат вообще лайкает в ответ
  const viewerPull = 0.5 + viewerSig.popularity; // привлекательный зритель (0.5..1.5)
  const penalty = subscriptionPenalty(candidateSig);
  const p = base * viewerPull * penalty;
  return Math.max(0.01, Math.min(1, p));
}
