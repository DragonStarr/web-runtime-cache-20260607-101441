// lib/commission.js
// Legal 2-tier (sub-affiliate) commission calculator for the partner program.
// Reference patterns: Crypto.com Sub-Affiliate, Bybit 40%/10%, Rewardful front-load.
//
// CORE LEGAL PRINCIPLE (NOT a pyramid):
//   - Commission is paid on a REAL purchase (Telegram Stars spend), never for recruitment.
//   - Hard cap of exactly 2 levels (L1 direct, L2 the referrer's referrer). No infinite chain.
//   - No entry fee; nobody earns purely from sign-ups.
//   - Total payout is capped to protect margin.
//
// All functions are pure and deterministic for unit testing.

export const MAX_TIERS = 2;

// Default commission rates by tier (share of the invitee's Stars spend).
// L1 = direct referrer, L2 = the referrer's referrer.
export const DEFAULT_RATES = {
  1: 0.25,
  2: 0.07,
};

// Front-loaded schedule (Rewardful pattern): higher % early, lower later.
// daysSinceActivation -> rate multiplier applied to base tier rate.
export const FRONTLOAD = {
  windowDays: 90,
  lateMultiplier: 0.5,
};

// Total payout across all tiers must not exceed this share of the revenue.
export const PAYOUT_MARGIN_CAP = 0.35;

// Minimum chargeable transaction (in Stars) that is eligible for commission.
export const MIN_TX_STARS = 1;

// Accrual window: commission only counts when the purchase happens within
// this many days of attribution (Crypto.com 30-day-window pattern).
export const ACCRUAL_WINDOW_DAYS = 30;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function daysBetween(aIso, bIso) {
  const a = new Date(aIso).getTime();
  const b = new Date(bIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) {
    return Infinity;
  }
  return Math.abs(b - a) / 86400000;
}

// Is a purchase eligible for commission accrual at all?
export function isAccrualEligible(args) {
  const opts = args || {};
  const amountStars = Number(opts.amountStars) || 0;
  if (amountStars < MIN_TX_STARS) {
    return { ok: false, reason: "below_min" };
  }
  if (opts.confirmed === false) {
    return { ok: false, reason: "unconfirmed" };
  }
  if (opts.refunded === true) {
    return { ok: false, reason: "refunded" };
  }
  if (opts.attributedAt && opts.purchasedAt) {
    const windowDays = opts.windowDays || ACCRUAL_WINDOW_DAYS;
    if (daysBetween(opts.attributedAt, opts.purchasedAt) > windowDays) {
      return { ok: false, reason: "out_of_window" };
    }
  }
  return { ok: true };
}

// Resolve the effective rate for a tier given front-load schedule.
export function effectiveRate(tier, daysSinceActivation, rates) {
  const table = rates || DEFAULT_RATES;
  const base = table[tier];
  if (!base) {
    return 0;
  }
  if (
    typeof daysSinceActivation === "number" &&
    daysSinceActivation > FRONTLOAD.windowDays
  ) {
    return base * FRONTLOAD.lateMultiplier;
  }
  return base;
}

// Build the eligible upline (max 2 levels), filtering fraud/ineligible nodes.
// upline: ordered array starting from the direct referrer.
// Each node: { userId, activated, daysSinceActivation }
export function eligibleUpline(payerId, upline) {
  const chain = Array.isArray(upline) ? upline : [];
  const seen = new Set();
  if (payerId != null) {
    seen.add(payerId);
  }
  const out = [];
  for (const node of chain) {
    if (out.length >= MAX_TIERS) {
      break;
    }
    if (!node || node.userId == null) {
      continue;
    }
    // self-referral / cycle guard
    if (seen.has(node.userId)) {
      continue;
    }
    seen.add(node.userId);
    if (node.activated === false) {
      continue;
    }
    out.push(node);
  }
  return out;
}

// Compute the 2-tier commission split for a single confirmed purchase.
// Returns { eligible, reason?, totalStars, payouts: [{ userId, tier, rate, amountStars }] }
export function computeCommission(args) {
  const opts = args || {};
  const gate = isAccrualEligible(opts);
  if (!gate.ok) {
    return { eligible: false, reason: gate.reason, totalStars: 0, payouts: [] };
  }
  const amountStars = Number(opts.amountStars) || 0;
  const rates = opts.rates || DEFAULT_RATES;
  const upline = eligibleUpline(opts.payerId, opts.upline);

  const payouts = [];
  for (let i = 0; i < upline.length; i++) {
    const tier = i + 1;
    const node = upline[i];
    const rate = effectiveRate(tier, node.daysSinceActivation, rates);
    if (rate <= 0) {
      continue;
    }
    payouts.push({
      userId: node.userId,
      tier: tier,
      rate: rate,
      amountStars: round2(amountStars * rate),
    });
  }

  // Margin cap: scale down proportionally if total payout exceeds the cap.
  const cap = round2(amountStars * PAYOUT_MARGIN_CAP);
  let total = round2(payouts.reduce((s, p) => s + p.amountStars, 0));
  if (total > cap && total > 0) {
    const scale = cap / total;
    for (const p of payouts) {
      p.amountStars = round2(p.amountStars * scale);
    }
    total = round2(payouts.reduce((s, p) => s + p.amountStars, 0));
  }

  return { eligible: true, totalStars: total, payouts: payouts };
}

// Aggregate per-tier commission GROUP BY rows ([{ tier, n, stars }]) into a
// partner-dashboard earnings summary. Pure/testable. Ensures 2-уровневый
// заработок (L2) учитывается, а не только прямые (L1) рефералы.
export function splitEarningsByTier(groups) {
  const acc = { l1Stars: 0, l1Count: 0, l2Stars: 0, l2Count: 0 };
  for (const g of Array.isArray(groups) ? groups : []) {
    const tier = Number(g.tier);
    const stars = Number(g.stars) || 0;
    const n = Number(g.n) || 0;
    if (tier === 1) {
      acc.l1Stars += stars;
      acc.l1Count += n;
    } else if (tier === 2) {
      acc.l2Stars += stars;
      acc.l2Count += n;
    }
  }
  acc.l1Stars = round2(acc.l1Stars);
  acc.l2Stars = round2(acc.l2Stars);
  acc.totalStars = round2(acc.l1Stars + acc.l2Stars);
  return acc;
}
