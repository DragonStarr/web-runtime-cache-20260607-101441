// lib/entitlements.js
// Единый источник правды по доступам (entitlements). Чистые детерминированные функции.
//
// Продуктовые решения (июнь 2026, гибрид Bumble «women-first» + Tinder/Hinge gating):
//  1) Девушки (gender 'f') получают ПОЛНЫЙ бесплатный доступ ко всем платным фичам.
//     Bumble строит бренд на «women-first»; мы идём дальше — для женщин всё бесплатно.
//  2) Премиум для остальных: булев is_premium ИЛИ срок premium_until ещё не истёк.
//  3) Фото: на профиле можно много фото, но без доступа видно только первые
//     PHOTO_FREE_LIMIT (3). Остальные «под замком» — паттерн как у Tinder/много кто.
//     ВАЖНО: сам владелец всегда видит все свои фото; девушки и премиум — тоже все.
//
// Эти функции НЕ ходят в БД и НЕ зависят от времени, кроме переданного `now`.

export const FEMALE = "f";
export const PHOTO_FREE_LIMIT = 3;
export const MAX_PHOTOS = 9; // верхняя граница загрузки (как Hinge: 6, Tinder: 9)

// Девушкам — всё бесплатно. Единая проверка пола, чтобы не плодить строковые сравнения.
export function isWomanFree(profile) {
  return !!profile && profile.gender === FEMALE;
}

// Активен ли срочный премиум (ISO-строка или null/undefined).
export function premiumActive(premiumUntil, now = Date.now()) {
  if (!premiumUntil) return false;
  const t = typeof premiumUntil === "number" ? premiumUntil : Date.parse(premiumUntil);
  return Number.isFinite(t) && t > now;
}

// Главный гейт: есть ли у пользователя полный доступ к платным фичам.
// Принимает «сырой» профиль из БД (is_premium / premium_until) или клиентский (isPremium).
export function hasFullAccess(profile, now = Date.now()) {
  if (!profile) return false;
  if (isWomanFree(profile)) return true;
  if (profile.is_premium === true || profile.isPremium === true) return true;
  const until = profile.premium_until ?? profile.premiumUntil ?? null;
  return premiumActive(until, now);
}

// Причина бесплатного доступа (для UI-бейджа). null — доступа нет.
export function accessReason(profile, now = Date.now()) {
  if (!profile) return null;
  if (isWomanFree(profile)) return "woman_free";
  if (profile.is_premium === true || profile.isPremium === true) return "premium";
  if (premiumActive(profile.premium_until ?? profile.premiumUntil ?? null, now)) return "premium";
  return null;
}

// Нормализация массива фото: строки-URL, без пустых, не больше MAX_PHOTOS.
export function normalizePhotos(photos) {
  if (!Array.isArray(photos)) return [];
  const out = [];
  const seen = new Set();
  for (const p of photos) {
    const url = typeof p === "string" ? p.trim() : "";
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= MAX_PHOTOS) break;
  }
  return out;
}

// Что показывать смотрящему: первые N открыты, остальные «под замком».
// isOwner — владелец профиля всегда видит всё. viewerHasAccess — премиум/девушка.
export function visiblePhotos(photos, { viewerHasAccess = false, isOwner = false } = {}) {
  const all = normalizePhotos(photos);
  if (isOwner || viewerHasAccess) {
    return { visible: all, lockedCount: 0, total: all.length, gated: false };
  }
  const visible = all.slice(0, PHOTO_FREE_LIMIT);
  return {
    visible,
    lockedCount: Math.max(0, all.length - PHOTO_FREE_LIMIT),
    total: all.length,
    gated: all.length > PHOTO_FREE_LIMIT,
  };
}

export default {
  FEMALE,
  PHOTO_FREE_LIMIT,
  MAX_PHOTOS,
  isWomanFree,
  premiumActive,
  hasFullAccess,
  accessReason,
  normalizePhotos,
  visiblePhotos,
};
