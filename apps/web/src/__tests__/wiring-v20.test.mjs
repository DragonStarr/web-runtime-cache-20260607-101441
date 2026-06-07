import { test } from "node:test";
import assert from "node:assert/strict";
import { recommendStableMatches } from "../lib/stableRecommend.js";
import { isStable } from "../lib/stableMatch.js";
import { applyTrustGate } from "../lib/trustGate.js";

const now = Date.now();
const pool = [
  { id: "a", interests: ["music", "hiking"], lastActive: now },
  { id: "b", interests: ["music", "art"], lastActive: now },
  { id: "c", interests: ["hiking", "art"], lastActive: now },
  { id: "d", interests: ["music", "hiking"], lastActive: now },
];

test("recommendStableMatches: устойчивое паросочетание без блокирующих пар", () => {
  const { pairs, prefs, engaged } = recommendStableMatches(pool, { now });
  assert.ok(Array.isArray(pairs));
  assert.equal(isStable(prefs, prefs, engaged), true);
});

test("applyTrustGate: TL0 уводит approved в premoderation", () => {
  const d = applyTrustGate({ allowed: true, status: "approved" }, 0);
  assert.equal(d.status, "pending");
  assert.equal(d.allowed, false);
});

test("applyTrustGate: TL1+ пропускает решение как есть", () => {
  const d = applyTrustGate({ allowed: true, status: "approved" }, 2);
  assert.equal(d.status, "approved");
  assert.equal(d.allowed, true);
});

test("applyTrustGate: явный reject не смягчается даже на TL0", () => {
  const d = applyTrustGate(
    { allowed: false, status: "rejected", reason: "x" },
    0,
  );
  assert.equal(d.status, "rejected");
});
