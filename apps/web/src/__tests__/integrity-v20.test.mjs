// L2-покрытие ровно тех мест, которые раньше были фейком/стабом:
// NSFW-решение, оффлайн-мэтч, валидация сообщений/стикеров.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decidePhotoModeration } from "../lib/photoModeration.js";
import { decideOfflineMatch } from "../lib/matchDecision.js";
import { normalizeMessage } from "../lib/messageKind.js";

test("NSFW: без классификатора фото НЕ авто-одобряется (pending)", () => {
  const r = decidePhotoModeration(null);
  assert.equal(r.allowed, false);
  assert.equal(r.status, "pending");
});
test("NSFW: высокий скор → rejected", () => {
  assert.equal(decidePhotoModeration({ nsfwScore: 0.9 }).status, "rejected");
});
test("NSFW: средний скор → pending", () => {
  assert.equal(decidePhotoModeration({ nsfwScore: 0.5 }).status, "pending");
});
test("NSFW: низкий скор → approved", () => {
  const r = decidePhotoModeration({ nsfwScore: 0.1 });
  assert.equal(r.allowed, true);
  assert.equal(r.status, "approved");
});

test("offline-match: только like и score>0.6", () => {
  assert.equal(decideOfflineMatch("like", 0.7), true);
  assert.equal(decideOfflineMatch("like", 0.6), false);
  assert.equal(decideOfflineMatch("like", 0.3), false);
  assert.equal(decideOfflineMatch("skip", 0.9), false);
  assert.equal(decideOfflineMatch("like", undefined), false);
});

test("message: пустой текст невалиден", () => {
  assert.equal(normalizeMessage({ text: "   " }).ok, false);
});
test("message: текст по умолчанию kind=text", () => {
  const r = normalizeMessage({ text: "привет" });
  assert.equal(r.ok, true);
  assert.equal(r.kind, "text");
  assert.equal(r.value, "привет");
});
test("message: стикер до 8 символов ок", () => {
  const r = normalizeMessage({ text: "👋", kind: "sticker" });
  assert.equal(r.ok, true);
  assert.equal(r.kind, "sticker");
});
test("message: длинный 'стикер' отклоняется (анти-обход)", () => {
  assert.equal(
    normalizeMessage({ text: "этослишкомдлинно", kind: "sticker" }).ok,
    false,
  );
});
