// lib/payouts.js
// Слой выплат партнёрам через ЮKassa Payouts API (POST /v3/payouts).
// Чистые детерминированные помощники: конвертация Stars→₽, лимиты,
// тело запроса, идемпотентность, парсинг вебхука. Реальный HTTP-вызов — в SEAM роута.
//
// Документация ЮKassa: лимиты разовой выплаты — мин 1 ₽, макс 500 000 ₽;
// для СБП нужны phone + bank_id; статусы pending→succeeded/canceled через вебхук.

export const PAYOUT_CURRENCY = "RUB"

// Лимиты ЮKassa на разовую выплату (из офиц. документации).
export const PAYOUT_LIMITS = { minRub: 1, maxRub: 500000 }

// Курс Stars→₽: комиссия копится в Stars, а ЮKassa платит в рублях.
// Берём консервативно из каталога планов (~1.6 ₽/звезда). При переходе на
// рублёвый приём (ЮKassa /v3/payments) комиссию можно сразу считать в ₽ (rate=1).
export const STAR_TO_RUB = 1.6

// Не дёргаем агрегатора на копейки — копим до порога.
export const MIN_PAYOUT_RUB = 100

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100
}

export function starsToRub(stars, rate = STAR_TO_RUB) {
  return round2((Number(stars) || 0) * rate)
}

// Можно ли выплатить сумму (порог + лимиты ЮKassa + баланс выплат).
export function canPayout(args) {
  const opts = args || {}
  const amt = Number(opts.amountRub) || 0
  if (amt < MIN_PAYOUT_RUB) return { ok: false, reason: "below_threshold" }
  if (amt < PAYOUT_LIMITS.minRub) return { ok: false, reason: "below_min" }
  if (amt > PAYOUT_LIMITS.maxRub) return { ok: false, reason: "above_max" }
  if (typeof opts.balanceRub === "number" && amt > opts.balanceRub) {
    return { ok: false, reason: "insufficient_balance" }
  }
  return { ok: true }
}

// Проверка реквизитов получателя. PAN карты у себя НЕ храним — только токен/синоним.
export function validateDestination(dest) {
  if (!dest || typeof dest !== "object") return { ok: false, reason: "no_destination" }
  if (dest.type === "sbp") {
    const phone = String(dest.phone || "").replace(/\D/g, "")
    if (phone.length < 11) return { ok: false, reason: "bad_phone" }
    if (!dest.bankId) return { ok: false, reason: "no_bank_id" }
    return { ok: true }
  }
  if (dest.type === "bank_card") {
    if (!dest.cardSynonym) return { ok: false, reason: "no_card_token" }
    return { ok: true }
  }
  if (dest.type === "yoo_money") {
    if (!dest.accountNumber) return { ok: false, reason: "no_account" }
    return { ok: true }
  }
  return { ok: false, reason: "unknown_destination_type" }
}

// Тело запроса POST /v3/payouts.
export function buildPayoutRequest(args) {
  const opts = args || {}
  const guard = canPayout({ amountRub: opts.amountRub })
  if (!guard.ok) return { ok: false, reason: guard.reason }
  const dest = opts.destination
  const dv = validateDestination(dest)
  if (!dv.ok) return { ok: false, reason: dv.reason }

  let destData
  if (dest.type === "sbp") {
    destData = {
      type: "sbp",
      phone: String(dest.phone).replace(/\D/g, ""),
      bank_id: String(dest.bankId),
    }
  } else if (dest.type === "bank_card") {
    destData = { type: "bank_card", card: { synonym: String(dest.cardSynonym) } }
  } else {
    destData = { type: "yoo_money", account_number: String(dest.accountNumber) }
  }

  return {
    ok: true,
    body: {
      amount: { value: round2(opts.amountRub).toFixed(2), currency: PAYOUT_CURRENCY },
      payout_destination_data: destData,
      description: String(opts.description || "Партнёрская выплата").slice(0, 128),
      metadata: opts.metadata || {},
    },
  }
}

// Детерминированный ключ идемпотентности: одна выплата на (бенефициар + батч).
export function payoutIdempotenceKey(beneficiaryId, batchId) {
  return "payout:" + String(beneficiaryId) + ":" + String(batchId)
}

// Нормализация вебхука ЮKassa payout.* -> {payoutId,status,paid,canceled}.
export function parsePayoutWebhook(event) {
  const ev = event || {}
  const obj = ev.object || {}
  let status = obj.status
  if (!status && typeof ev.event === "string") {
    status = ev.event.split(".")[1]
  }
  status = status || "unknown"
  return {
    payoutId: obj.id || null,
    status,
    paid: status === "succeeded",
    canceled: status === "canceled",
    amountRub: obj.amount && obj.amount.value != null ? Number(obj.amount.value) : null,
    metadata: obj.metadata || {},
  }
}
