import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeThreadMessages } from "../lib/mergeThread.js";

test("mergeThreadMessages: серверные сообщения — источник правды", () => {
  const server = [
    { from: "them", text: "привет", ts: 1 },
    { from: "me", text: "как дела", ts: 2 },
  ];
  const merged = mergeThreadMessages(server, []);
  assert.deepEqual(merged, server);
});

test("mergeThreadMessages: неподтверждённое pending не исчезает между поллингами", () => {
  const server = [{ from: "them", text: "привет", ts: 1 }];
  const local = [
    { from: "them", text: "привет", ts: 1 },
    { from: "me", text: "ещё не дошло", ts: 2, pending: true },
  ];
  const merged = mergeThreadMessages(server, local);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].text, "ещё не дошло");
  assert.equal(merged[1].pending, true);
});

test("mergeThreadMessages: подтверждённое сервером pending не дублируется", () => {
  const server = [
    { from: "them", text: "привет", ts: 1 },
    { from: "me", text: "дошло", ts: 2 },
  ];
  const local = [
    { from: "them", text: "привет", ts: 1 },
    { from: "me", text: "дошло", ts: 2, pending: true },
  ];
  const merged = mergeThreadMessages(server, local);
  assert.equal(merged.length, 2);
  assert.equal(merged.filter((m) => m.text === "дошло").length, 1);
  assert.ok(!merged.some((m) => m.pending));
});

test("mergeThreadMessages: устойчив к пустым/невалидным входам", () => {
  assert.deepEqual(mergeThreadMessages(null, null), []);
  assert.deepEqual(
    mergeThreadMessages(undefined, [{ from: "me", text: "x", pending: true }]),
    [{ from: "me", text: "x", pending: true }],
  );
});
