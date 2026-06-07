import { test } from "node:test";
import assert from "node:assert/strict";
import {
  requiredConsentKeys, canCompleteSignup, hasAllRequiredConsents,
  normalizeSelfEmployed, canReceivePayout, SELF_EMPLOYED, SELF_EMPLOYED_STEPS,
  LEGAL_DOCS,
} from "../lib/legal.js";

test("signup required consents: tos/privacy/age18, NOT marketing", () => {
  const req = requiredConsentKeys("signup");
  assert.ok(req.includes("tos") && req.includes("privacy") && req.includes("age18"));
  assert.ok(!req.includes("marketing"));
});

test("canCompleteSignup gates on all required boxes", () => {
  assert.equal(canCompleteSignup({ tos: true, privacy: true }), false); // age18 missing
  assert.equal(canCompleteSignup({ tos: true, privacy: true, age18: true }), true);
  assert.equal(canCompleteSignup(["tos", "privacy", "age18", "marketing"]), true);
});

test("normalizeSelfEmployed maps values", () => {
  assert.equal(normalizeSelfEmployed(true), SELF_EMPLOYED.YES);
  assert.equal(normalizeSelfEmployed("no"), SELF_EMPLOYED.NO);
  assert.equal(normalizeSelfEmployed(undefined), SELF_EMPLOYED.UNKNOWN);
});

test("canReceivePayout: blocks non self-employed, asks to register", () => {
  const r = canReceivePayout({ selfEmployed: "no", consents: {} });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "not_self_employed");
  assert.equal(r.needsSelfEmployed, true);
});

test("canReceivePayout: self-employed but no partner terms", () => {
  const r = canReceivePayout({ selfEmployed: "yes", consents: {} });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "partner_terms_not_accepted");
});

test("canReceivePayout: ok when self-employed + partner consents", () => {
  const r = canReceivePayout({ selfEmployed: "yes", consents: { partner_terms: true, partner_selfemployed: true, partner_tax: true } });
  assert.equal(r.ok, true);
});

test("self-employed steps present and docs versioned", () => {
  assert.equal(SELF_EMPLOYED_STEPS.length, 4);
  assert.ok(LEGAL_DOCS.tos.version && LEGAL_DOCS.partner.version);
});
