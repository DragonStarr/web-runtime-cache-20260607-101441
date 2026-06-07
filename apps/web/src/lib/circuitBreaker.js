// Circuit breaker (устойчивость) — порт паттерна opossum/cockatiel, dependency-free.
// Состояния: closed → open (после N ошибок) → half-open (после cooldown) → closed/open.
// Оборачиваем вызовы к внешним сервисам (NSFW API, media-воркер, агрегатор платежей),
// чтобы не валить всю систему при их падении (fail-fast + авто-восстановление).
export const BREAKER_STATES = {
  CLOSED: "closed",
  OPEN: "open",
  HALF_OPEN: "half_open",
};

export function createBreaker(opts = {}) {
  const failureThreshold = opts.failureThreshold ?? 5;
  const cooldownMs = opts.cooldownMs ?? 30_000;
  const successThreshold = opts.successThreshold ?? 2; // успехов в half-open до закрытия
  let state = BREAKER_STATES.CLOSED;
  let failures = 0;
  let successes = 0;
  let openedAt = 0;

  function canRequest(now = Date.now()) {
    if (state === BREAKER_STATES.OPEN) {
      if (now - openedAt >= cooldownMs) {
        state = BREAKER_STATES.HALF_OPEN;
        successes = 0;
        return true; // пробный запрос
      }
      return false;
    }
    return true;
  }

  function onSuccess() {
    if (state === BREAKER_STATES.HALF_OPEN) {
      successes += 1;
      if (successes >= successThreshold) {
        state = BREAKER_STATES.CLOSED;
        failures = 0;
        successes = 0;
      }
    } else {
      failures = 0;
    }
  }

  function onFailure(now = Date.now()) {
    if (state === BREAKER_STATES.HALF_OPEN) {
      state = BREAKER_STATES.OPEN; // пробный запрос не удался — снова открываем
      openedAt = now;
      failures = failureThreshold;
      return;
    }
    failures += 1;
    if (failures >= failureThreshold) {
      state = BREAKER_STATES.OPEN;
      openedAt = now;
    }
  }

  function getState() {
    return state;
  }

  // Обёртка вызова: если цепь открыта — fallback либо ошибка circuit_open.
  async function exec(fn, fallback, now = Date.now()) {
    if (!canRequest(now)) {
      if (typeof fallback === "function") return fallback();
      const err = new Error("circuit_open");
      err.code = "circuit_open";
      throw err;
    }
    try {
      const r = await fn();
      onSuccess();
      return r;
    } catch (e) {
      onFailure(Date.now());
      if (typeof fallback === "function") return fallback(e);
      throw e;
    }
  }

  return { canRequest, onSuccess, onFailure, getState, exec };
}
