// Tests for referral.js v2 additions: variableReward + showReferralPrompt
import assert from "node:assert/strict";
import { test } from "node:test";

// --- inline pure functions (mirrors lib/referral.js) ---
function variableReward(baseRewinds, rng) {
  var rand = typeof rng === "function" ? rng() : Math.random();
  var bonus = rand < 0.20 ? baseRewinds : 0;
  return { rewinds: baseRewinds + bonus, lucky: bonus > 0 };
}

function showReferralPrompt(me) {
  if (!me || typeof me !== "object") return false;
  if (!me.isActivated) return false;
  var mc = Number(me.matchCount) || 0;
  if (mc < 1) return false;
  if (me.referralShownAt) {
    var age = Date.now() - Number(me.referralShownAt);
    if (age < 86400e3) return false;
  }
  return true;
}

function generateReferralCode(userId) {
  var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  var s = "ryadom:" + String(userId == null ? "" : userId);
  var h = 2166136261 >>> 0;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  var code = "";
  for (var j = 0; j < 6; j++) { h = Math.imul(h ^ (h >>> 13), 16777619) >>> 0; code += CODE_ALPHABET[h % CODE_ALPHABET.length]; }
  return code;
}

function validateReferral(input) {
  var r = input || {};
  var referrerId = r.referrerId; var inviteeId = r.inviteeId;
  var existingInviteeIds = r.existingInviteeIds || [];
  var recentTimestamps = r.recentTimestamps || [];
  var now = r.now !== undefined ? r.now : Date.now();
  if (!referrerId || !inviteeId) return { ok: false, reason: "missing_ids" };
  if (String(referrerId) === String(inviteeId)) return { ok: false, reason: "self_referral" };
  if (r.referrerInitDataId && r.inviteeInitDataId && String(r.referrerInitDataId) === String(r.inviteeInitDataId))
    return { ok: false, reason: "self_referral" };
  if (existingInviteeIds.map(String).includes(String(inviteeId))) return { ok: false, reason: "duplicate" };
  var HOUR = 3600e3; var DAY = 86400e3;
  var lastHour = recentTimestamps.filter(function(t) { return now - t < HOUR; }).length;
  var lastDay  = recentTimestamps.filter(function(t) { return now - t < DAY; }).length;
  if (lastHour >= 10) return { ok: false, reason: "velocity_hour" };
  if (lastDay  >= 30) return { ok: false, reason: "velocity_day" };
  return { ok: true };
}

// ======================== variableReward ========================
test("variableReward: base case no lucky", function() {
  var res = variableReward(1, function() { return 0.5; });
  assert.equal(res.rewinds, 1);
  assert.equal(res.lucky, false);
});

test("variableReward: lucky triggers at <0.20", function() {
  var res = variableReward(1, function() { return 0.19; });
  assert.equal(res.rewinds, 2);
  assert.equal(res.lucky, true);
});

test("variableReward: lucky boundary at exactly 0.20 = no bonus", function() {
  var res = variableReward(1, function() { return 0.20; });
  assert.equal(res.lucky, false);
});

test("variableReward: baseRewinds=3 lucky doubles to 6", function() {
  var res = variableReward(3, function() { return 0.0; });
  assert.equal(res.rewinds, 6);
  assert.equal(res.lucky, true);
});

test("variableReward: distribution ~20% lucky in 1000 samples", function() {
  var lucky = 0;
  for (var i = 0; i < 1000; i++) { if (variableReward(1).lucky) lucky++; }
  assert.ok(lucky >= 100 && lucky <= 350, "expected ~200 lucky, got " + lucky);
});

// ======================== showReferralPrompt ========================
test("showReferralPrompt: no me = false", function() {
  assert.equal(showReferralPrompt(null), false);
});

test("showReferralPrompt: not activated = false", function() {
  assert.equal(showReferralPrompt({ isActivated: false, matchCount: 5 }), false);
});

test("showReferralPrompt: 0 matches = false", function() {
  assert.equal(showReferralPrompt({ isActivated: true, matchCount: 0 }), false);
});

test("showReferralPrompt: 1+ match, activated, never shown = true", function() {
  assert.equal(showReferralPrompt({ isActivated: true, matchCount: 1 }), true);
});

test("showReferralPrompt: shown <24h ago = false", function() {
  var shownAt = Date.now() - 3600e3; // 1h ago
  assert.equal(showReferralPrompt({ isActivated: true, matchCount: 3, referralShownAt: shownAt }), false);
});

test("showReferralPrompt: shown >24h ago = true", function() {
  var shownAt = Date.now() - 86401e3; // 24h+1s ago
  assert.equal(showReferralPrompt({ isActivated: true, matchCount: 3, referralShownAt: shownAt }), true);
});

// ======================== generateReferralCode ========================
test("generateReferralCode: stable for same userId", function() {
  assert.equal(generateReferralCode(42), generateReferralCode(42));
});

test("generateReferralCode: different for different userId", function() {
  assert.notEqual(generateReferralCode(1), generateReferralCode(2));
});

test("generateReferralCode: 6 chars, valid alphabet", function() {
  var code = generateReferralCode(999);
  assert.equal(code.length, 6);
  assert.ok(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code));
});

// ======================== validateReferral velocity ========================
test("validateReferral: ok on clean slate", function() {
  var r = validateReferral({ referrerId: "A", inviteeId: "B" });
  assert.equal(r.ok, true);
});

test("validateReferral: blocks velocity_hour at 10", function() {
  var now = Date.now();
  var ts = Array.from({ length: 10 }, function() { return now - 60e3; });
  var r = validateReferral({ referrerId: "A", inviteeId: "B", recentTimestamps: ts, now: now });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "velocity_hour");
});

test("validateReferral: blocks velocity_day at 30", function() {
  var now = Date.now();
  var ts = Array.from({ length: 30 }, function() { return now - 3600e3 * 2; });
  var r = validateReferral({ referrerId: "A", inviteeId: "B", recentTimestamps: ts, now: now });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "velocity_day");
});
