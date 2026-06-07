// lib/limits.js
// Анти-спам для общей ленты/комментариев. Чистые функции + in-memory store.
//
// Принцип (июнь 2026): лимиты ДЕЙСТВУЮТ ДАЖЕ ДЛЯ ПРЕМИУМ — подписка
// даёт фичи, НО НЕ право спамить. Это защита сообщества, а не монетизация.
//
// Алгоритм: token-bucket (burst + ровный refill) — референс oneuptime/«Token Bucket
// Implementation» (2026) и Zuplo «10 best practices for API rate limiting 2026». Плюс
// поведенческие фильтры: min-интервал, дедуп одинакового текста, флуд одной ссылкой.
//
// НА ПРОДЕ на нескольких инстансах in-memory Map не работает — заменить store
// на Redis/Upstash (интерфейс store совместим: get/set по ключу).

// Политика комментариев (одинаково для всех, включая премиум).
export const COMMENT_POLICY = {
  capacity: 5, // burst: максимум комментов подряд
  refillPerMin: 5, // восстановление: 5 токенов в минуту
  minIntervalMs: 2000, // не чаще 1 коммента в 2 секунды
  dedupeWindowMs: 60000, // одинаковый текст нельзя повторять в течение минуты
  maxLen: 500,
};

export const POST_POLICY = {
  capacity: 3,
  refillPerMin: 2,
  minIntervalMs: 5000,
  dedupeWindowMs: 120000,
  maxLen: 1000,
};

export const REACTION_POLICY = {
  capacity: 8,
  refillPerMin: 18,
  minIntervalMs: 650,
  dedupeWindowMs: 0,
  maxLen: 16,
};

// Простой in-memory store. Ключ -> произвольный JSON. Совместим с Redis-обёрткой.
export function createMemoryStore() {
  const m = new Map();
  return {
    get: (k) => (m.has(k) ? m.get(k) : null),
    set: (k, v) => { m.set(k, v); },
    _map: m,
  };
}

// Общий дефолтный store для рунтайма (один на процесс).
export const defaultStore = createMemoryStore();

// Нормализация текста для дедупа (регистр + схлопывание пробелов).
function norm(text) {
  return String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

// Token-bucket + поведенческие проверки. Возвращает {ok, reason, retryAfterMs}.
// Чистая: всё состояние в store, время — аргумент now.
export function checkRate(key, policy, { now = Date.now(), text = null, store = defaultStore } = {}) {
  const p = policy;
  const prev = store.get(key) || { tokens: p.capacity, ts: now, last: 0, recent: [] };

  // refill по прошедшему времени
  const elapsed = Math.max(0, now - prev.ts);
  const refill = (elapsed / 60000) * p.refillPerMin;
  let tokens = Math.min(p.capacity, prev.tokens + refill);

  // min-интервал между действиями
  if (prev.last && now - prev.last < p.minIntervalMs) {
    store.set(key, { ...prev, tokens, ts: now });
    return { ok: false, reason: "too_fast", retryAfterMs: p.minIntervalMs - (now - prev.last) };
  }

  // дедуп одинакового текста
  let recent = (prev.recent || []).filter((r) => now - r.t <= p.dedupeWindowMs);
  if (text != null) {
    const n = norm(text);
    if (n && recent.some((r) => r.n === n)) {
      store.set(key, { ...prev, tokens, ts: now, recent });
      return { ok: false, reason: "duplicate", retryAfterMs: p.dedupeWindowMs };
    }
  }

  // токены исчерпаны
  if (tokens < 1) {
    const needMs = ((1 - tokens) / p.refillPerMin) * 60000;
    store.set(key, { ...prev, tokens, ts: now, recent });
    return { ok: false, reason: "rate_limited", retryAfterMs: Math.ceil(needMs) };
  }

  // успех: списываем токен, фиксируем время и текст
  tokens -= 1;
  if (text != null) {
    const n = norm(text);
    if (n) recent.push({ n, t: now });
  }
  store.set(key, { tokens, ts: now, last: now, recent });
  return { ok: true, reason: null, retryAfterMs: 0, tokensLeft: Math.floor(tokens) };
}

// Эвристика «это похоже на спам» (без внешних сервисов): много ссылок,
// сплошные капсы, повтор одного символа, слишком длинно.
export function looksLikeSpam(text, policy = COMMENT_POLICY) {
  const s = String(text || "");
  if (s.length > policy.maxLen) return { spam: true, reason: "too_long" };
  const links = (s.match(/https?:\/\/|t\.me\/|wa\.me\/|@\w{3,}/gi) || []).length;
  if (links >= 2) return { spam: true, reason: "too_many_links" };
  const letters = s.replace(/[^\p{L}]/gu, "");
  if (letters.length >= 8) {
    const caps = (s.match(/\p{Lu}/gu) || []).length;
    if (caps / letters.length > 0.7) return { spam: true, reason: "shouting" };
  }
  if (/(.)\1{9,}/u.test(s)) return { spam: true, reason: "char_flood" };
  return { spam: false, reason: null };
}

export default { COMMENT_POLICY, POST_POLICY, REACTION_POLICY, createMemoryStore, defaultStore, checkRate, looksLikeSpam };
