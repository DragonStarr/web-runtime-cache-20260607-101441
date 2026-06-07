import assert from "node:assert"
import crypto from "node:crypto"
import {
	buildDataCheckString,
	signInitData,
	validateInitData,
	parseInitData,
} from "../src/lib/auth.js"
import {
	mergeGrants,
	tierForCount,
	inviteeGrantOnActivation,
	referrerGrantOnActivation,
	applyGrant,
} from "../src/lib/rewards.js"

let passed = 0
function t(name, fn) {
	fn()
	passed++
}

const BOT = "123456:TESTTOKEN"

function makeInitData(fields, token) {
	const params = new URLSearchParams(fields)
	const raw = params.toString()
	const hash = signInitData(raw, token)
	params.set("hash", hash)
	return params.toString()
}

// --- auth: initData validation ---
t("valid initData passes", () => {
	const raw = makeInitData(
		{ auth_date: "1000", query_id: "abc", user: JSON.stringify({ id: 7, first_name: "A" }) },
		BOT,
	)
	const r = validateInitData(raw, BOT)
	assert.equal(r.ok, true)
	assert.equal(r.user.id, 7)
})
t("tampered hash rejected", () => {
	let raw = makeInitData({ auth_date: "1000", query_id: "abc" }, BOT)
	raw = raw.replace(/query_id=abc/, "query_id=HACKED")
	assert.equal(validateInitData(raw, BOT).reason, "bad_hash")
})
t("wrong token rejected", () => {
	const raw = makeInitData({ auth_date: "1000" }, BOT)
	assert.equal(validateInitData(raw, "999:OTHER").reason, "bad_hash")
})
t("missing hash rejected", () => {
	assert.equal(validateInitData("auth_date=1", BOT).reason, "no_hash")
})
t("missing input rejected", () => {
	assert.equal(validateInitData("", BOT).reason, "missing_input")
	assert.equal(validateInitData("x=1", "").reason, "missing_input")
})
t("expired rejected", () => {
	const raw = makeInitData({ auth_date: "1000" }, BOT)
	const r = validateInitData(raw, BOT, { maxAgeSeconds: 60, now: 2000000 })
	assert.equal(r.reason, "expired")
})
t("fresh within maxAge ok", () => {
	const now = 1000000
	const raw = makeInitData({ auth_date: String(Math.floor(now / 1000)) }, BOT)
	assert.equal(validateInitData(raw, BOT, { maxAgeSeconds: 3600, now: now }).ok, true)
})
t("data check string sorted, excludes hash", () => {
	const dcs = buildDataCheckString("b=2&a=1&hash=zzz")
	assert.equal(dcs, "a=1\nb=2")
})
t("parseInitData maps pairs", () => {
	assert.equal(parseInitData("a=1&b=2").b, "2")
})

// --- rewards: fulfillment ---
t("invitee grant", () => {
	const g = inviteeGrantOnActivation()
	assert.equal(g.premiumDays, 3)
	assert.equal(g.rewinds, 1)
})
t("referrer base grant (no milestone)", () => {
	const g = referrerGrantOnActivation(2)
	assert.equal(g.premiumDays, 3)
	assert.equal(g.boosts, 1)
	assert.equal(g.superLikes, 0)
})
t("milestone bonus at count=3", () => {
	const g = referrerGrantOnActivation(3)
	assert.equal(g.premiumDays, 3 + 7)
	assert.equal(g.boosts, 1 + 1)
	assert.equal(g.superLikes, 2)
})
t("verifiedBadge at count=5", () => {
	assert.equal(referrerGrantOnActivation(5).verifiedBadge, true)
})
t("tierForCount picks highest", () => {
	assert.equal(tierForCount(4).min, 3)
	assert.equal(tierForCount(100).min, 10)
	assert.equal(tierForCount(0), null)
})
t("mergeGrants sums + OR badge", () => {
	const g = mergeGrants({ premiumDays: 1, boosts: 1 }, { premiumDays: 2, verifiedBadge: true })
	assert.equal(g.premiumDays, 3)
	assert.equal(g.boosts, 1)
	assert.equal(g.verifiedBadge, true)
})
t("applyGrant mutates profile purely", () => {
	const base = { premiumDays: 1, earned_rewinds: 0 }
	const out = applyGrant(base, { premiumDays: 3, boosts: 2, superLikes: 1, rewinds: 1, verifiedBadge: true })
	assert.equal(out.premiumDays, 4)
	assert.equal(out.boosts, 2)
	assert.equal(out.superLikes, 1)
	assert.equal(out.earned_rewinds, 1)
	assert.equal(out.verifiedBadge, true)
	assert.equal(base.premiumDays, 1) // original untouched
})
t("full activation flow both sides", () => {
	let referrer = { premiumDays: 0 }
	let invitee = { premiumDays: 0 }
	referrer = applyGrant(referrer, referrerGrantOnActivation(1))
	invitee = applyGrant(invitee, inviteeGrantOnActivation())
	assert.equal(referrer.premiumDays, 3)
	assert.equal(referrer.superLikes, 1)
	assert.equal(invitee.premiumDays, 3)
})

console.log("auth+rewards tests passed:", passed)
