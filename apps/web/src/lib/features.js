// Фичи-движок «Рядом»: умный дефолт возраста, % совместимости, причины мэтча,
// айсбрейкеры, верификация. Чистые функции — тестируемы и переиспользуемы.
//
// Референсы (июнь 2026), паттерны взяты как REFERENCE (не копипаст репозитория):
//  - Twinby: показ % совместимости в карточке + бейдж верификации профиля
//  - Hinge/Bumble: prompts/ice-breakers, «opening move»
//  - GetStream (анти-фрод): верификация как сигнал доверия
// Формулы и тексты — наши.

export const AGE_FLOOR = 18;
export const AGE_CEIL = 100;

export function clampAge(age) {
  const n = Math.round(Number(age));
  if (!Number.isFinite(n)) return AGE_FLOOR;
  return Math.max(AGE_FLOOR, Math.min(AGE_CEIL, n));
}

// Умный дефолт фильтра возраста: старт от возраста пользователя
// (пример из ТЗ: 24 → фильтр включается от 24), потолок = возраст + spread.
// Ползунок при этом всегда можно утянуть вниз до AGE_FLOOR (18).
export function defaultAgeFilter(userAge, { spread = 6 } = {}) {
  const base = clampAge(userAge);
  return { ageMin: base, ageMax: Math.min(base + spread, AGE_CEIL) };
}

export function ageFilterBounds() {
  return { floor: AGE_FLOOR, ceil: AGE_CEIL };
}

// Пересечение интересов (массив общих тегов).
export function sharedInterests(a = [], b = []) {
  const setB = new Set(Array.isArray(b) ? b : []);
  return (a || []).filter((t) => setB.has(t));
}

// 0..1 score → 0..100 целое, с мягким полом, чтобы карточки не показывали 0%.
export function compatibilityPercent(score) {
  const s = Number(score);
  if (!Number.isFinite(s) || s <= 0) return 0;
  return Math.max(1, Math.min(100, Math.round(s * 100)));
}

// Профиль считается проверенным, если он явно verified или фото одобрено модерацией.
export function isVerified(p) {
  if (!p) return false;
  return p.verified === true || p.photoStatus === "approved";
}

// Фильтр «только проверенные».
export function applyVerifiedFilter(list = [], { verifiedOnly = false } = {}) {
  if (!verifiedOnly) return list;
  return list.filter((p) => isVerified(p));
}

// «Почему мэтч»: человекочитаемые причины (общие интересы, вайб, онлайн, рядом, верификация).
export function matchReasons(viewer, candidate, { now = Date.now() } = {}) {
  const reasons = [];
  const shared = sharedInterests(viewer?.interests, candidate?.interests);
  if (shared.length) {
    reasons.push(
      shared.length === 1
        ? `Общий интерес: ${shared[0]}`
        : `${shared.length} общих интереса: ${shared.slice(0, 3).join(", ")}`,
    );
  }
  if (viewer?.topic && candidate?.topic && viewer.topic === candidate.topic) {
    reasons.push("Один и тот же вайб сегодня");
  }
  const last = candidate?.lastActive;
  if (typeof last === "number" && now - last <= 3.6e6) {
    reasons.push("Сейчас онлайн");
  }
  if (typeof candidate?.distance === "number" && candidate.distance <= 1500) {
    reasons.push("Совсем рядом");
  }
  if (isVerified(candidate)) reasons.push("Профиль подтверждён");
  return reasons;
}

export const GENERIC_OPENERS = [
  "Привет! Чем сегодня занят(а)?",
  "Заметил(а) у нас общие интересы — расскажи, как проводишь время?",
  "Если бы был выбор: кофе или прогулка прямо сейчас?",
  "Какой план на ближайшие выходные?",
];

// Айсбрейкеры: сначала персонализируем по общим интересам, добиваем дженериками.
export function icebreakers(viewer, candidate, { count = 3 } = {}) {
  const out = [];
  const shared = sharedInterests(viewer?.interests, candidate?.interests);
  for (const tag of shared) {
    out.push(`Вижу, тебе заходит «${tag}». С чего всё началось?`);
    if (out.length >= count) break;
  }
  for (const g of GENERIC_OPENERS) {
    if (out.length >= count) break;
    out.push(g);
  }
  return out.slice(0, count);
}
