// lib/referral.js — Партнёрская/реферальная программа «Рядом» (чистая логика, без сети/БД).
// Стратегия (июнь 2026, источники: §22 блокнота «Стек», Andrew Chen, Rivo/Extole/Cello):
//  • GIVE-GET: двусторонняя награда (приглашающий + приглашённый) — +29% участия
//  • VARIABLE REWARD: 20% шанс x2 ревайндов (психология slot-machine — Cello 2026)
//  • MOMENT TRIGGER: showReferralPrompt() — промпт в пик эмоций (первый мэтч)
//  • ACTIVATION GATE: награда — только после заполнения профиля + 18+
//  • VELOCITY CAP: антифрод, нет самоприглашений, нет дублей
//  • Telegram start_param атрибуция: бесплатная, нативная

// Алфавит без похожих символов (0/O, 1/I) — легко диктовать.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Детерминированный короткий код из userId (FNV-1a, 6 символов).
export function generateReferralCode(userId) {
  const s = "ryadom:" + String(userId == null ? "" : userId);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let code = "";
  for (let i = 0; i < 6; i++) {
    h = Math.imul(h ^ (h >>> 13), 16777619) >>> 0;
    code += CODE_ALPHABET[h % CODE_ALPHABET.length];
  }
  return code;
}

export const REF_PREFIX = "ref_";

export function buildStartParam(code) {
  return REF_PREFIX + String(code || "").toUpperCase();
}

export function parseStartParam(startParam) {
  if (typeof startParam !== "string") return null;
  const v = startParam.trim();
  if (!v.toLowerCase().startsWith(REF_PREFIX)) return null;
  const code = v.slice(REF_PREFIX.length).toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(code) ? code : null;
}

export function buildInviteLink(botUsername, code) {
  const u = String(botUsername || "").replace(/^@/, "");
  return "https://t.me/" + u + "/app?startapp=" + buildStartParam(code);
}

// --- Двусторонние награды ---
export const REWARD_INVITEE = { premiumDays: 3, rewinds: 1 };
export const REWARD_REFERRER_BASE = { premiumDays: 3, boosts: 1 };

// --- VARIABLE REWARD (слот-машинная психология, Cello 2026) ---
// 20% шанс x2 ревайндов поверх базовой награды.
// rng: 0..1 (внешний для тестируемости; по умолчанию Math.random).
export function variableReward(baseRewinds, rng) {
  const rand = typeof rng === "function" ? rng() : Math.random();
  const bonus = rand < 0.20 ? baseRewinds : 0; // 20% lucky double
  return { rewinds: baseRewinds + bonus, lucky: bonus > 0 };
}

// --- Майлстоны ---
export const REFERRAL_TIERS = [
  { count: 1,  reward: { premiumDays: 3,  boosts: 1 },           label: "1 друг — 3 дня премиум + буст" },
  { count: 3,  reward: { premiumDays: 7,  superLikes: 3 },        label: "3 друга — неделя премиум + 3 суперлайка" },
  { count: 5,  reward: { premiumDays: 14, verifiedBadge: true },  label: "5 друзей — 2 недели премиум + бейдж" },
  { count: 10, reward: { premiumDays: 30 },                       label: "10 друзей — месяц премиум" },
];

export function tierForCount(count) {
  const n = Number(count) || 0;
  let best = null;
  for (const t of REFERRAL_TIERS) if (n >= t.count) best = t;
  return best;
}

export function nextTier(count) {
  const n = Number(count) || 0;
  return REFERRAL_TIERS.find((t) => t.count > n) || null;
}

// --- Активационный гейт ---
export const ACTIVATION = { minAge: 18 };

export function isActivated(profile) {
  if (!profile || typeof profile !== "object") return false;
  const age = Number(profile.age) || 0;
  const name = (profile.name || "").trim();
  const interests = Array.isArray(profile.interests) ? profile.interests : [];
  return age >= ACTIVATION.minAge && name.length >= 2 && interests.length >= 1;
}

// --- Антифрод ---
export const VELOCITY = { maxPerHour: 10, maxPerDay: 30 };

export function validateReferral(input) {
  const {
    referrerId,
    inviteeId,
    referrerInitDataId,
    inviteeInitDataId,
    existingInviteeIds = [],
    recentTimestamps = [],
    now = Date.now(),
  } = input || {};

  if (!referrerId || !inviteeId) return { ok: false, reason: "missing_ids" };
  if (String(referrerId) === String(inviteeId)) return { ok: false, reason: "self_referral" };
  if (
    referrerInitDataId &&
    inviteeInitDataId &&
    String(referrerInitDataId) === String(inviteeInitDataId)
  )
    return { ok: false, reason: "self_referral" };
  if (existingInviteeIds.map(String).includes(String(inviteeId)))
    return { ok: false, reason: "duplicate" };

  const HOUR = 3600e3;
  const DAY = 86400e3;
  const lastHour = recentTimestamps.filter((t) => now - t < HOUR).length;
  const lastDay  = recentTimestamps.filter((t) => now - t < DAY).length;
  if (lastHour >= VELOCITY.maxPerHour) return { ok: false, reason: "velocity_hour" };
  if (lastDay  >= VELOCITY.maxPerDay)  return { ok: false, reason: "velocity_day" };

  return { ok: true };
}

// --- Статистика для экрана ---
export function referralStats(records) {
  const list = Array.isArray(records) ? records : [];
  const activated = list.filter((r) => r && r.activated).length;
  const next = nextTier(activated);
  return {
    invited:   list.length,
    activated,
    pending:   list.length - activated,
    tier:      tierForCount(activated),
    next,
    toNext:    next ? next.count - activated : 0,
  };
}

// --- MOMENT TRIGGER (вызывается после первого мэтча) ---
// me: { matchCount, referralShownAt?, isActivated }
// Возвращает true, если нужно показать баннер.
export function showReferralPrompt(me) {
  if (!me || typeof me !== "object") return false;
  if (!me.isActivated) return false;
  const mc = Number(me.matchCount) || 0;
  if (mc < 1) return false;
  // Показывать не чаще одного раза в 24ч.
  if (me.referralShownAt) {
    const age = Date.now() - Number(me.referralShownAt);
    if (age < 86400e3) return false;
  }
  return true;
}
