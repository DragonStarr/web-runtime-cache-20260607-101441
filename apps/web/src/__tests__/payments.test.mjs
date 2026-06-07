import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getPlan,
  premiumUntil,
  buildStarsInvoice,
  verifyAmount,
  grantForPlan,
  isDuplicate,
  isDemoPaymentsAllowed,
  isDemoProviderPaymentId,
  validatePaymentConfirmation,
  PLANS,
} from "../lib/payments.js";

test("getPlan: известные планы и null для неизвестного", () => {
  assert.ok(getPlan("month"));
  assert.ok(getPlan("year"));
  assert.ok(getPlan("boost"));
  assert.equal(getPlan("nope"), null);
});

test("premiumUntil: прибавляет дни плана", () => {
  const from = Date.UTC(2026, 0, 1);
  assert.equal(premiumUntil("month", from), new Date(from + 30 * 86400000).toISOString());
  assert.equal(premiumUntil("year", from), new Date(from + 365 * 86400000).toISOString());
});

test("premiumUntil: null для разового буста и неизвестного плана", () => {
  assert.equal(premiumUntil("boost"), null);
  assert.equal(premiumUntil("nope"), null);
});

test("buildStarsInvoice: XTR + сумма из каталога", () => {
  const inv = buildStarsInvoice("year");
  assert.equal(inv.ok, true);
  assert.equal(inv.payload.currency, "XTR");
  assert.equal(inv.payload.prices[0].amount, PLANS.year.stars);
  assert.ok(inv.payload.payload.startsWith("year:"));
});

test("buildStarsInvoice: неизвестный план", () => {
  assert.equal(buildStarsInvoice("x").ok, false);
});

test("verifyAmount: anti-tamper", () => {
  assert.equal(verifyAmount("month", PLANS.month.stars).ok, true);
  assert.equal(verifyAmount("month", 1).ok, false);
  assert.equal(verifyAmount("nope", 1).ok, false);
});

test("grantForPlan: буст даёт boost, месяц даёт дни", () => {
  assert.equal(grantForPlan("boost").boosts, 1);
  assert.equal(grantForPlan("month").premiumDays, 30);
  assert.equal(grantForPlan("nope"), null);
});

test("isDuplicate: идемпотентность", () => {
  assert.equal(isDuplicate([{ x: 1 }]), true);
  assert.equal(isDuplicate([]), false);
  assert.equal(isDuplicate(null), false);
});

test("demo payments: разрешены только вне production и не при явном отключении", () => {
  assert.equal(isDemoPaymentsAllowed({ NODE_ENV: "development" }), true);
  assert.equal(isDemoPaymentsAllowed({ NODE_ENV: "production" }), false);
  assert.equal(isDemoPaymentsAllowed({ NODE_ENV: "development", DISABLE_DEMO_PAYMENTS: "true" }), false);
});

test("payment confirmation: demo id блокируется в production", () => {
  assert.equal(isDemoProviderPaymentId("demo:abc"), true);
  assert.equal(isDemoProviderPaymentId("tg:abc"), false);
  assert.deepEqual(
    validatePaymentConfirmation({
      providerPaymentId: "demo:abc",
      env: { NODE_ENV: "production" },
    }),
    { ok: false, reason: "demo_disabled" },
  );
});

test("payment confirmation: real provider in production requires secret", () => {
  assert.deepEqual(
    validatePaymentConfirmation({
      providerPaymentId: "tg:abc",
      env: { NODE_ENV: "production" },
    }),
    { ok: false, reason: "missing_confirm_secret" },
  );
  assert.deepEqual(
    validatePaymentConfirmation({
      providerPaymentId: "tg:abc",
      env: { NODE_ENV: "production", PAYMENTS_CONFIRM_SECRET: "s" },
      secret: "s",
    }),
    { ok: true, demo: false },
  );
});
