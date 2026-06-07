import { test } from "node:test";
import assert from "node:assert/strict";
import { moderateText } from "../lib/moderation.js";

const originalFetch = globalThis.fetch;

test("moderateText: chat can send clean pending text without delay", async (t) => {
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      allowed: false,
      status: "pending",
      reason: "manual review",
    }),
  });

  const result = await moderateText("Привет, давай погуляем", {
    allowPending: true,
  });

  assert.equal(result.allowed, true);
  assert.equal(result.status, "pending");
  assert.equal(result.pendingModeration, true);
});

test("moderateText: explicit reject still blocks chat", async (t) => {
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({
      allowed: false,
      status: "rejected",
      reason: "blocked",
    }),
  });

  const result = await moderateText("Привет", { allowPending: true });

  assert.equal(result.allowed, false);
  assert.equal(result.status, "rejected");
  assert.equal(result.pendingModeration, undefined);
});

test("moderateText: quick anti-spam rules still run before chat pending mode", async (t) => {
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async () => {
    throw new Error("server moderation should not be called");
  };

  const result = await moderateText("Пиши мне https://spam.test", {
    allowPending: true,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.status, "rejected");
});
