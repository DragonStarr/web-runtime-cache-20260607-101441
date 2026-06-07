import { test } from "node:test";
import assert from "node:assert/strict";
import { isSensitiveKey, maskPhone, maskTail, redactPII, pick } from "../lib/privacy.js";

test("isSensitiveKey catches case-insensitive sensitive fields", () => {
  assert.ok(isSensitiveKey("phone"));
  assert.ok(isSensitiveKey("Card_Synonym"));
  assert.ok(isSensitiveKey("INITDATA"));
  assert.ok(!isSensitiveKey("name"));
});

test("maskPhone keeps only last 2 digits", () => {
  assert.equal(maskPhone("+7 (916) 123-45-67"), "***67");
  assert.equal(maskPhone("5"), "***");
});

test("maskTail never shows full value", () => {
  assert.equal(maskTail("1234567890123456"), "****3456");
});

test("redactPII deep-redacts secrets, masks phone, keeps safe fields", () => {
  const out = redactPII({
    name: "Аня", phone: "+79161234567",
    payout: { card_synonym: "abc", bank_id: "100000000111", amount: 100 },
    token: "xyz", nested: { lat: 55.7, lng: 37.6, topic: "sport" },
  });
  assert.equal(out.name, "Аня");
  assert.equal(out.phone, "***67");
  assert.equal(out.payout.card_synonym, "[redacted]");
  assert.equal(out.payout.bank_id, "[redacted]");
  assert.equal(out.payout.amount, 100);
  assert.equal(out.token, "[redacted]");
  assert.equal(out.nested.lat, "[redacted]");
  assert.equal(out.nested.topic, "sport");
});

test("redactPII does not mutate input", () => {
  const input = { phone: "+79990001122" };
  redactPII(input);
  assert.equal(input.phone, "+79990001122");
});

test("pick whitelists fields", () => {
  assert.deepEqual(pick({ a: 1, b: 2, c: 3 }, ["a", "c"]), { a: 1, c: 3 });
});
