// РЕЦИПРОКНЫЙ рекомендатель (people-to-people): кандидат высоко ранжируется,
// только если A→B И B→A вероятны. + жёсткие фильтры + буст активных.
import { reciprocalAvailability } from "./reciprocalSignals.js";

// Косинусное сходство по тегам интересов (overlap на множествах).
export function interestSimilarity(aTags = [], bTags = []) {
  if (!aTags.length || !bTags.length) return 0;
  const setB = new Set(bTags);
  const inter = aTags.filter((t) => setB.has(t)).length;
  return inter / Math.sqrt(aTags.length * bTags.length); // косинус для бинарных векторов
}

// Буст недавно активных, даун-ранк «мёртвых анкет».
export function activityScore(lastActiveMs, now = Date.now()) {
  const hours = (now - lastActiveMs) / 3.6e6;
  if (hours <= 1) return 1;
  if (hours <= 24) return 0.8;
  if (hours <= 72) return 0.55;
  if (hours <= 24 * 7) return 0.3;
  return 0.1; // почти мёртвая анкета
}

// Оценка «вероятности лайка» в одну сторону.
function directionalScore(viewerTags, candidate, now) {
  const sim = interestSimilarity(viewerTags, candidate.interests);
  const act = activityScore(candidate.lastActive, now);
  return 0.7 * sim + 0.3 * act;
}

// Реципрокный скор: гармоническое среднее двух направлений.
export function reciprocalScore(viewer, candidate, now = Date.now()) {
  const aToB = directionalScore(viewer.interests, candidate, now);
  // Обратное направление (B→A). База — контентное приближение по интересам.
  const interestApprox =
    0.7 * interestSimilarity(candidate.interests, viewer.interests) +
    0.3 * activityScore(viewer.lastActive ?? now, now);
  // Если есть НАБЛЮДАЕМЫЕ сигналы (история лайков) — гибрид: контент + RECON-
  // взаимная доступность (избирательность/перегрузка кандидата + привлекательность зрителя).
  let bToA = interestApprox;
  if (viewer.signals && candidate.signals) {
    const avail = reciprocalAvailability(viewer.signals, candidate.signals);
    bToA = 0.5 * interestApprox + 0.5 * avail;
  }
  if (aToB + bToA === 0) return 0;
  return (2 * aToB * bToA) / (aToB + bToA);
}

// Жёсткие фильтры + ранжирование.
export function rankCandidates(viewer, candidates, opts) {
  const {
    topic,
    maxRadiusM,
    ageMin = 18,
    ageMax = 99,
    verifiedOnly = false,
    now = Date.now(),
  } = opts;
  return candidates
    .filter((c) => c.id !== viewer.id)
    .filter((c) => !c.ghostMode)
    .filter((c) => c.age >= ageMin && c.age <= ageMax)
    .filter((c) => (topic && topic !== "all" ? c.topic === topic : true))
    .filter((c) => (maxRadiusM ? c.distance <= maxRadiusM : true))
    .filter((c) =>
      verifiedOnly ? c.verified === true || c.photoStatus === "approved" : true,
    )
    .map((c) => ({ ...c, score: reciprocalScore(viewer, c, now) }))
    .sort((a, b) => b.score - a.score);
}
