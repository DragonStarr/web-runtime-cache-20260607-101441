// lib/auth.js
// Real Telegram Mini App initData validation (HMAC-SHA256).
// Reference: official Telegram WebApp validation algorithm + telegram-mini-apps/init-data.
// Replaces the previous null stub. Pure + testable with node:crypto.

import crypto from "node:crypto"

export function parseInitData(raw) {
	const params = new URLSearchParams(raw || "")
	const obj = {}
	for (const [k, v] of params.entries()) {
		obj[k] = v
	}
	return obj
}

// data_check_string = sorted "key=value" pairs (excluding hash) joined by \n
export function buildDataCheckString(raw) {
	const params = new URLSearchParams(raw || "")
	const pairs = []
	for (const [k, v] of params.entries()) {
		if (k === "hash") {
			continue
		}
		pairs.push(k + "=" + v)
	}
	pairs.sort()
	return pairs.join("\n")
}

// Compute the expected hash for a given initData + bot token.
export function signInitData(raw, botToken) {
	const dcs = buildDataCheckString(raw)
	const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest()
	return crypto.createHmac("sha256", secret).update(dcs).digest("hex")
}

// Validate initData. Returns { ok, reason?, user?, authDate? }.
export function validateInitData(raw, botToken, opts) {
	const options = opts || {}
	if (!raw || !botToken) {
		return { ok: false, reason: "missing_input" }
	}
	const params = new URLSearchParams(raw)
	const hash = params.get("hash")
	if (!hash) {
		return { ok: false, reason: "no_hash" }
	}
	const computed = signInitData(raw, botToken)
	// constant-time compare
	const a = Buffer.from(computed, "hex")
	const b = Buffer.from(hash, "hex")
	if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
		return { ok: false, reason: "bad_hash" }
	}
	const authDate = Number(params.get("auth_date")) || 0
	if (options.maxAgeSeconds && authDate) {
		const nowSec = options.now
			? Math.floor(options.now / 1000)
			: Math.floor(Date.now() / 1000)
		if (nowSec - authDate > options.maxAgeSeconds) {
			return { ok: false, reason: "expired" }
		}
	}
	let user = null
	const u = params.get("user")
	if (u) {
		try {
			user = JSON.parse(u)
		} catch (e) {
			user = null
		}
	}
	return { ok: true, user: user, authDate: authDate }
}
