// Feature flags / kill-switch (управление выкатом и аварийное отключение фич).
// Референс: Unleash / OpenFeature (env-driven, dependency-free).
// Флаги из process.env: FLAG_<NAME>=on|off|<percent>. Процентная раскатка —
// детерминированная по userId (sticky), НЕ Math.random (иначе фича мигает между запросами).
export const DEFAULT_FLAGS = {
  presence_map: true,
  video_circles: false, // требует transcode-воркер (infra) — по умолчанию выкл
  vk_mini_app: false,
  reciprocal_ranking: true,
  compatibility_questions: true,
};

// FNV-1a — быстрый детерминированный хеш для sticky-бакетинга.
function hashStr(s) {
  let h = 2166136261 >>> 0;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function bucketPercent(userId, flag) {
  return hashStr(flag + ":" + userId) % 100; // 0..99
}

function readEnv(flag) {
  if (typeof process === "undefined" || !process.env) return undefined;
  return process.env["FLAG_" + String(flag).toUpperCase()];
}

// Включена ли фича для контекста. env — инъектируемая функция для тестов.
export function isEnabled(flag, ctx = {}, env = readEnv) {
  const raw = typeof env === "function" ? env(flag) : undefined;
  let setting = raw;
  if (setting == null) {
    const d = DEFAULT_FLAGS[flag];
    setting = d === true ? "on" : d === false || d == null ? "off" : d;
  }
  if (setting === "on" || setting === true) return true;
  if (setting === "off" || setting === false || setting == null) return false;
  const pct = Number(setting);
  if (!Number.isFinite(pct) || pct <= 0) return false;
  if (pct >= 100) return true;
  const uid = ctx.userId ?? "anon";
  return bucketPercent(uid, flag) < pct;
}

export function allFlags(ctx = {}, env = readEnv) {
  const out = {};
  for (const k of Object.keys(DEFAULT_FLAGS)) out[k] = isEnabled(k, ctx, env);
  return out;
}
