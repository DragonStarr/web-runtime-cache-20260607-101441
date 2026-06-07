import { test } from "node:test";
import assert from "node:assert/strict";
import {
  latestIncomingStickerKey,
  stickerMessageKey,
} from "../lib/stickerDelivery.js";

test("sticker delivery: ключ сообщения стабилен по id или времени", () => {
  assert.equal(stickerMessageKey({ id: 17, ts: 20 }), 17);
  assert.equal(stickerMessageKey({ ts: 20 }), 20);
  assert.equal(stickerMessageKey(null), null);
});

test("sticker delivery: выбирается только последний входящий стикер", () => {
  const key = latestIncomingStickerKey([
    { id: 1, from: "them", kind: "sticker" },
    { id: 2, from: "them", kind: "text" },
    { id: 3, from: "me", kind: "sticker" },
    { id: 4, from: "them", kind: "sticker" },
  ]);
  assert.equal(key, 4);
});

test("sticker delivery: пустая история безопасна", () => {
  assert.equal(latestIncomingStickerKey([]), null);
  assert.equal(latestIncomingStickerKey(null), null);
});
