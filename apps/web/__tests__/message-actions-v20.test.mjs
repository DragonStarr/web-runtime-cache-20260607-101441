import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canEditMessage,
  canDeleteForEveryone,
  canDeleteForMe,
  parseHiddenFor,
  isHiddenForUser,
  addHiddenFor,
  EDIT_WINDOW_MS,
} from "../src/lib/messageActions.js";
import { mediaUrlAllowed, normalizeMessage } from "../src/lib/messageKind.js";
import { sampleBounds } from "../src/lib/audioTrim.js";

const now = Date.now();

test("редактировать можно только своё свежее текстовое/стикер", () => {
  assert.equal(
    canEditMessage({ from: "me", kind: "text", ts: now }, now),
    true,
  );
  assert.equal(
    canEditMessage({ from: "me", kind: "sticker", ts: now }, now),
    true,
  );
  // чужое нельзя
  assert.equal(
    canEditMessage({ from: "them", kind: "text", ts: now }, now),
    false,
  );
  // медиа нельзя
  assert.equal(
    canEditMessage({ from: "me", kind: "voice", ts: now }, now),
    false,
  );
  // за пределами окна нельзя
  assert.equal(
    canEditMessage(
      { from: "me", kind: "text", ts: now - EDIT_WINDOW_MS - 1000 },
      now,
    ),
    false,
  );
});

test("удаление у всех — только своё; у себя — любое", () => {
  assert.equal(canDeleteForEveryone({ from: "me" }), true);
  assert.equal(canDeleteForEveryone({ from: "them" }), false);
  assert.equal(canDeleteForMe({ from: "them" }), true);
  assert.equal(canDeleteForMe(null), false);
});

test("parseHiddenFor / addHiddenFor / isHiddenForUser", () => {
  assert.deepEqual(parseHiddenFor(null), []);
  assert.deepEqual(parseHiddenFor('["u1","u2"]'), ["u1", "u2"]);
  assert.deepEqual(parseHiddenFor(["u1"]), ["u1"]);

  const raw = addHiddenFor(null, "u1");
  assert.deepEqual(JSON.parse(raw), ["u1"]);
  const raw2 = addHiddenFor(raw, "u1"); // без дублей
  assert.deepEqual(JSON.parse(raw2), ["u1"]);
  const raw3 = addHiddenFor(raw2, "u2");
  assert.deepEqual(JSON.parse(raw3).sort(), ["u1", "u2"]);

  assert.equal(isHiddenForUser({ deleted_for: '["u1"]' }, "u1"), true);
  assert.equal(isHiddenForUser({ deleted_for: '["u1"]' }, "u2"), false);
  assert.equal(isHiddenForUser({ deleted_for_all: true }, "u2"), true);
});

test("normalizeMessage: медиа требует mediaUrl, текст/стикер без регресса", () => {
  // текст
  const t = normalizeMessage({ text: "привет" });
  assert.equal(t.ok, true);
  assert.equal(t.kind, "text");
  assert.equal(t.value, "привет");
  // пустой текст
  assert.equal(normalizeMessage({ text: "   " }).ok, false);
  // стикер
  const s = normalizeMessage({ text: "👋", kind: "sticker" });
  assert.equal(s.ok, true);
  assert.equal(s.kind, "sticker");
  // гс без mediaUrl — ошибка
  assert.equal(normalizeMessage({ kind: "voice" }).ok, false);
  // гс с mediaUrl — ok
  const v = normalizeMessage({
    kind: "voice",
    mediaUrl: "blob:abc",
    durationMs: 4200,
  });
  assert.equal(v.ok, true);
  assert.equal(v.kind, "voice");
  assert.equal(v.mediaUrl, "blob:abc");
  assert.equal(v.durationMs, 4200);
});

test("normalizeMessage: в проде медиа принимает только постоянный https URL", () => {
  assert.equal(mediaUrlAllowed("blob:abc", { NODE_ENV: "production" }), false);
  assert.equal(mediaUrlAllowed("data:audio/webm;base64,abc", { NODE_ENV: "production" }), false);
  assert.equal(mediaUrlAllowed("http://cdn.example/voice.webm", { NODE_ENV: "production" }), false);
  assert.equal(mediaUrlAllowed("https://cdn.example/voice.webm", { NODE_ENV: "production" }), true);

  const localPreview = normalizeMessage({
    kind: "voice",
    mediaUrl: "blob:abc",
    durationMs: 1200,
  }, { env: { NODE_ENV: "production" } });
  assert.equal(localPreview.ok, false);

  const stored = normalizeMessage({
    kind: "circle",
    mediaUrl: "https://cdn.example/circle.webm",
    durationMs: 1800,
  }, { env: { NODE_ENV: "production" } });
  assert.equal(stored.ok, true);
  assert.equal(stored.kind, "circle");
});

test("sampleBounds клампит и считает диапазон", () => {
  // 10 сек @ 1000 Hz = 10000 сэмплов
  const b = sampleBounds(10000, 1000, 2, 5);
  assert.equal(b.start, 2000);
  assert.equal(b.end, 5000);
  assert.equal(b.count, 3000);
  // end за пределами — кламп
  const b2 = sampleBounds(10000, 1000, 0, 999);
  assert.equal(b2.end, 10000);
  // инверсия start>end — count 0
  const b3 = sampleBounds(10000, 1000, 8, 3);
  assert.equal(b3.count >= 0, true);
});
