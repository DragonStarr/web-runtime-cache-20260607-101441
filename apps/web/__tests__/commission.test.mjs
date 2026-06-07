import assert from "node:assert"
import {
	MAX_TIERS,
	DEFAULT_RATES,
	PAYOUT_MARGIN_CAP,
	FRONTLOAD,
	isAccrualEligible,
	effectiveRate,
	eligibleUpline,
	computeCommission,
} from "../src/lib/commission.js"

let passed = 0
function t(name, fn) {
	fn()
	passed++
}

// --- accrual eligibility ---
t("below min stars rejected", () => {
	assert.equal(isAccrualEligible({ amountStars: 0 }).ok, false)
})
t("unconfirmed rejected", () => {
	assert.equal(isAccrualEligible({ amountStars: 100, confirmed: false }).ok, false)
})
t("refunded rejected", () => {
	assert.equal(isAccrualEligible({ amountStars: 100, refunded: true }).ok, false)
})
t("out of window rejected", () => {
	const r = isAccrualEligible({
		amountStars: 100,
		attributedAt: "2026-01-01",
		purchasedAt: "2026-03-01",
	})
	assert.equal(r.ok, false)
	assert.equal(r.reason, "out_of_window")
})
t("within window ok", () => {
	assert.equal(
		isAccrualEligible({
			amountStars: 100,
			attributedAt: "2026-01-01",
			purchasedAt: "2026-01-10",
		}).ok,
		true,
	)
})

// --- effective rate / front-load ---
t("front-load full early", () => {
	assert.equal(effectiveRate(1, 10), DEFAULT_RATES[1])
})
t("front-load halved late", () => {
	assert.equal(effectiveRate(1, FRONTLOAD.windowDays + 1), DEFAULT_RATES[1] * FRONTLOAD.lateMultiplier)
})
t("unknown tier => 0", () => {
	assert.equal(effectiveRate(3, 1), 0)
})

// --- eligible upline (anti-pyramid cap + fraud) ---
t("cap at 2 levels", () => {
	const up = eligibleUpline("payer", [
		{ userId: "a", activated: true },
		{ userId: "b", activated: true },
		{ userId: "c", activated: true },
	])
	assert.equal(up.length, MAX_TIERS)
	assert.deepEqual(up.map((n) => n.userId), ["a", "b"])
})
t("self-referral filtered", () => {
	const up = eligibleUpline("payer", [{ userId: "payer", activated: true }, { userId: "a", activated: true }])
	assert.deepEqual(up.map((n) => n.userId), ["a"])
})
t("cycle filtered", () => {
	const up = eligibleUpline("payer", [{ userId: "a", activated: true }, { userId: "a", activated: true }])
	assert.equal(up.length, 1)
})
t("unactivated filtered", () => {
	const up = eligibleUpline("payer", [{ userId: "a", activated: false }, { userId: "b", activated: true }])
	assert.deepEqual(up.map((n) => n.userId), ["b"])
})

// --- computeCommission ---
t("two tier split", () => {
	const r = computeCommission({
		payerId: "payer",
		amountStars: 100,
		upline: [{ userId: "a", activated: true }, { userId: "b", activated: true }],
	})
	assert.equal(r.eligible, true)
	assert.equal(r.payouts.length, 2)
	assert.equal(r.payouts[0].tier, 1)
	assert.equal(r.payouts[0].amountStars, 25)
	assert.equal(r.payouts[1].tier, 2)
	assert.equal(r.payouts[1].amountStars, 7)
})
t("single tier when no L2", () => {
	const r = computeCommission({
		payerId: "payer",
		amountStars: 100,
		upline: [{ userId: "a", activated: true }],
	})
	assert.equal(r.payouts.length, 1)
	assert.equal(r.payouts[0].amountStars, 25)
})
t("ineligible purchase => empty", () => {
	const r = computeCommission({ payerId: "p", amountStars: 0, upline: [{ userId: "a", activated: true }] })
	assert.equal(r.eligible, false)
	assert.equal(r.payouts.length, 0)
})
t("margin cap enforced", () => {
	// rates that would exceed cap: 50% + 30% = 80% of 100 = 80 > cap 35
	const r = computeCommission({
		payerId: "payer",
		amountStars: 100,
		rates: { 1: 0.5, 2: 0.3 },
		upline: [{ userId: "a", activated: true }, { userId: "b", activated: true }],
	})
	const total = r.payouts.reduce((s, p) => s + p.amountStars, 0)
	assert.ok(total <= 100 * PAYOUT_MARGIN_CAP + 0.01, "total within cap")
})
t("no upline => no payouts but eligible", () => {
	const r = computeCommission({ payerId: "p", amountStars: 100, upline: [] })
	assert.equal(r.eligible, true)
	assert.equal(r.payouts.length, 0)
})

console.log("commission tests passed:", passed)
