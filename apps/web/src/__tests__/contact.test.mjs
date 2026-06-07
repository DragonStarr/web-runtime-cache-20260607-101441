import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTelegramUsername,
  telegramContact,
} from "../lib/contact.js";

test("telegram username is normalized for profile contacts", () => {
  assert.equal(normalizeTelegramUsername("alex_2026"), "@alex_2026");
  assert.equal(normalizeTelegramUsername("@alex_2026"), "@alex_2026");
  assert.equal(
    normalizeTelegramUsername("https://t.me/alex_2026"),
    "@alex_2026",
  );
});

test("telegram username rejects unsafe or invalid values", () => {
  assert.equal(normalizeTelegramUsername("@bad"), "");
  assert.equal(normalizeTelegramUsername("@bad-name"), "");
  assert.equal(normalizeTelegramUsername("javascript:alert(1)"), "");
});

test("telegramContact exposes a safe t.me URL only when available", () => {
  assert.deepEqual(telegramContact({ telegramUsername: "@alex_2026" }), {
    available: true,
    label: "@alex_2026",
    url: "https://t.me/alex_2026",
  });
  assert.equal(telegramContact({}).available, false);
});
