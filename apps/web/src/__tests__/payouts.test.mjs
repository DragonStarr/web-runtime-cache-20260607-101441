import { test } from "node:test";
import assert from "node:assert/strict";
import {
  starsToRub,
  canPayout,
  validateDestination,
  buildPayoutRequest,
  payoutIdempotenceKey,
  parsePayoutWebhook,
  PAYOUT_LIMITS,
  MIN_PAYOUT_RUB,
} from "../lib/payouts.js";

test("starsToRub converts with rate", () => {
  assert.equal(starsToRub(100, 1.6), 160);
  assert.equal(starsToRub(0), 0);
});

test("canPayout enforces threshold and YooKassa limits", () => {
  assert.equal(canPayout({ amountRub: MIN_PAYOUT_RUB - 1 }).ok, false);
  assert.equal(canPayout({ amountRub: 150 }).ok, true);
  assert.equal(canPayout({ amountRub: PAYOUT_LIMITS.maxRub + 1 }).reason, "above_max");
  assert.equal(canPayout({ amountRub: 150, balanceRub: 100 }).reason, "insufficient_balance");
});

test("validateDestination checks sbp / card / yoo_money", () => {
  assert.equal(validateDestination({ type: "sbp", phone: "79000000000", bankId: "100000000111" }).ok, true);
  assert.equal(validateDestination({ type: "sbp", phone: "123", bankId: "x" }).reason, "bad_phone");
  assert.equal(validateDestination({ type: "sbp", phone: "79000000000" }).reason, "no_bank_id");
  assert.equal(validateDestination({ type: "bank_card", cardSynonym: "tok_1" }).ok, true);
  assert.equal(validateDestination({ type: "bank_card" }).reason, "no_card_token");
  assert.equal(validateDestination({ type: "weird" }).reason, "unknown_destination_type");
  assert.equal(validateDestination(null).ok, false);
});

test("buildPayoutRequest builds valid SBP body within limits", () => {
  const r = buildPayoutRequest({
    amountRub: 250,
    destination: { type: "sbp", phone: "7 (900) 000-00-00", bankId: "100000000111" },
    description: "x",
  });
  assert.equal(r.ok, true);
  assert.equal(r.body.amount.value, "250.00");
  assert.equal(r.body.amount.currency, "RUB");
  assert.equal(r.body.payout_destination_data.type, "sbp");
  assert.equal(r.body.payout_destination_data.phone, "79000000000");
  assert.equal(r.body.payout_destination_data.bank_id, "100000000111");
});

test("buildPayoutRequest builds bank_card with synonym (no PAN)", () => {
  const r = buildPayoutRequest({
    amountRub: 500,
    destination: { type: "bank_card", cardSynonym: "tok_abc" },
  });
  assert.equal(r.ok, true);
  assert.equal(r.body.payout_destination_data.type, "bank_card");
  assert.equal(r.body.payout_destination_data.card.synonym, "tok_abc");
});

test("buildPayoutRequest rejects below threshold", () => {
  const r = buildPayoutRequest({ amountRub: 5, destination: { type: "sbp", phone: "79000000000", bankId: "1" } });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "below_threshold");
});

test("payoutIdempotenceKey is deterministic per batch", () => {
  assert.equal(payoutIdempotenceKey("u1", "b1"), payoutIdempotenceKey("u1", "b1"));
  assert.notEqual(payoutIdempotenceKey("u1", "b1"), payoutIdempotenceKey("u1", "b2"));
});

test("parsePayoutWebhook maps succeeded / canceled", () => {
  const s = parsePayoutWebhook({ event: "payout.succeeded", object: { id: "po-1", status: "succeeded", amount: { value: "250.00" } } });
  assert.equal(s.paid, true);
  assert.equal(s.canceled, false);
  assert.equal(s.payoutId, "po-1");
  assert.equal(s.amountRub, 250);
  const c = parsePayoutWebhook({ event: "payout.canceled", object: { id: "po-2", status: "canceled" } });
  assert.equal(c.canceled, true);
  assert.equal(c.paid, false);
});
