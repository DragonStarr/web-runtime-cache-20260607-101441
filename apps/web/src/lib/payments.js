// lib/payments.js
// Платёжный слой: каталог планов + чистые детерминированные помощники.
// Логика платежа ГОТОВА: создание инвойса (Telegram Stars XTR), расчёт срока
// премиума, anti-tamper проверка суммы, идемпотентность по provider_payment_id.
// ОСТАЛОСЬ подключить АГРЕГАТОРА — вставить реальный вызов Bot API
// createInvoiceLink / Stripe Checkout в SEAM-точке роута /api/payments.

export const PLANS = {
  month: { id: "month", title: "Рядом+ · 1 месяц", days: 30, rub: 399, stars: 250, boost: 0 },
  year: { id: "year", title: "Рядом+ · 12 месяцев", days: 365, rub: 2388, stars: 1500, boost: 0 },
  boost: { id: "boost", title: "Буст видимости", days: 0, rub: 99, stars: 60, boost: 1 },
}

export function getPlan(id) {
  return PLANS[id] || null
}

// ISO-дата окончания премиума (null для разовых покупок без срока, напр. буст).
export function premiumUntil(planId, fromMs = Date.now()) {
  const p = getPlan(planId)
  if (!p || !p.days) return null
  return new Date(fromMs + p.days * 86400000).toISOString()
}

// XTR-инвойс для Telegram Stars (формат Bot API sendInvoice / createInvoiceLink).
export function buildStarsInvoice(planId) {
  const p = getPlan(planId)
  if (!p) return { ok: false, reason: "unknown_plan" }
  return {
    ok: true,
    payload: {
      title: p.title,
      description: p.id === "boost" ? "Разовый буст видимости" : "Подписка Рядом+",
      payload: p.id + ":" + Date.now(),
      currency: "XTR",
      prices: [{ label: p.title, amount: p.stars }],
    },
  }
}

// Какой grant даёт план (дни премиума / бусты).
export function grantForPlan(planId) {
  const p = getPlan(planId)
  if (!p) return null
  return { premiumDays: p.days || 0, boosts: p.boost || 0 }
}

// Anti-tamper: сумма платежа должна точно совпадать с каталогом.
export function verifyAmount(planId, amountStars) {
  const p = getPlan(planId)
  if (!p) return { ok: false, reason: "unknown_plan" }
  if (Number(amountStars) !== p.stars) return { ok: false, reason: "amount_mismatch" }
  return { ok: true }
}

export function isDemoPaymentsAllowed(env = {}) {
  return env.DISABLE_DEMO_PAYMENTS !== "true" && env.NODE_ENV !== "production"
}

export function isDemoProviderPaymentId(providerPaymentId) {
  return String(providerPaymentId || "").startsWith("demo:")
}

export function validatePaymentConfirmation({ providerPaymentId, env = {}, secret = "" } = {}) {
  if (isDemoProviderPaymentId(providerPaymentId)) {
    return isDemoPaymentsAllowed(env)
      ? { ok: true, demo: true }
      : { ok: false, reason: "demo_disabled" }
  }

  const expected = env.PAYMENTS_CONFIRM_SECRET || ""
  if (!expected) {
    return env.NODE_ENV === "production"
      ? { ok: false, reason: "missing_confirm_secret" }
      : { ok: true, demo: false }
  }

  return secret === expected
    ? { ok: true, demo: false }
    : { ok: false, reason: "bad_confirm_secret" }
}

// Идемпотентность: один обработанный provider_payment_id = одно начисление.
export function isDuplicate(existingRows) {
  return Array.isArray(existingRows) && existingRows.length > 0
}
