// lib/rewards.js
// Reward FULFILLMENT for the referral program (non-cash, growth-aligned).
// Reference: Dropbox/PayPal two-sided rewards + milestone tiers (Andrew Chen).
// Previously only earned_rewinds were granted; this actually applies
// premiumDays / boosts / superLikes / verifiedBadge.

export const REWARD_INVITEE = { premiumDays: 3, rewinds: 1 }
export const REWARD_REFERRER_BASE = { premiumDays: 3, boosts: 1 }

// Milestone bonuses by cumulative count of ACTIVATED referrals.
export const TIER_BONUSES = [
	{ min: 1, premiumDays: 0, boosts: 0, superLikes: 1 },
	{ min: 3, premiumDays: 7, boosts: 1, superLikes: 2 },
	{ min: 5, premiumDays: 14, boosts: 2, superLikes: 3, verifiedBadge: true },
	{ min: 10, premiumDays: 30, boosts: 5, superLikes: 5, verifiedBadge: true },
]

export function tierForCount(count) {
	let t = null
	for (const tier of TIER_BONUSES) {
		if (count >= tier.min) {
			t = tier
		}
	}
	return t
}

function emptyGrant() {
	return {
		premiumDays: 0,
		boosts: 0,
		superLikes: 0,
		rewinds: 0,
		verifiedBadge: false,
	}
}

export function mergeGrants() {
	const out = emptyGrant()
	for (let i = 0; i < arguments.length; i++) {
		const g = arguments[i]
		if (!g) {
			continue
		}
		out.premiumDays += g.premiumDays || 0
		out.boosts += g.boosts || 0
		out.superLikes += g.superLikes || 0
		out.rewinds += g.rewinds || 0
		out.verifiedBadge = out.verifiedBadge || !!g.verifiedBadge
	}
	return out
}

// Grant for invitee at activation.
export function inviteeGrantOnActivation() {
	return mergeGrants(REWARD_INVITEE)
}

// Grant for referrer when an invitee activates.
// activatedCount = total activated referrals AFTER this one.
// Base grant each time + milestone bonus only when crossing exactly that tier.
export function referrerGrantOnActivation(activatedCount) {
	const crossed = TIER_BONUSES.find((t) => t.min === activatedCount) || null
	return mergeGrants(REWARD_REFERRER_BASE, crossed)
}

// Apply a grant to a profile, returning a NEW profile (pure).
export function applyGrant(profile, grant) {
	const p = Object.assign({}, profile || {})
	const g = grant || emptyGrant()
	p.premiumDays = (p.premiumDays || 0) + (g.premiumDays || 0)
	p.boosts = (p.boosts || 0) + (g.boosts || 0)
	p.superLikes = (p.superLikes || 0) + (g.superLikes || 0)
	p.earned_rewinds = (p.earned_rewinds || 0) + (g.rewinds || 0)
	if (g.verifiedBadge) {
		p.verifiedBadge = true
	}
	return p
}
