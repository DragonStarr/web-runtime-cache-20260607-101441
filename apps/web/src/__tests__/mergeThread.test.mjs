import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confirmLocalMessage,
  mergeThreadMessages,
  settleLocalMessage,
} from "../lib/mergeThread.js";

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

test("mergeThreadMessages: offline-сообщение не исчезает после пустого серверного треда", () => {
  const local = [
    {
      from: "me",
      text: "сеть отвалилась",
      ts: 2,
      pending: false,
      offline: true,
    },
  ];
  const merged = mergeThreadMessages([], local);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].text, "сеть отвалилась");
  assert.equal(merged[0].offline, true);
});

test("mergeThreadMessages: устойчив к пустым/невалидным входам", () => {
  assert.deepEqual(mergeThreadMessages(null, null), []);
  assert.deepEqual(
    mergeThreadMessages(undefined, [{ from: "me", text: "x", pending: true }]),
    [{ from: "me", text: "x", pending: true }],
  );
});

test("mergeThreadMessages: duplicate pending messages are matched one by one", () => {
  const server = [{ id: 10, from: "me", text: "same", ts: 3 }];
  const local = [
    { from: "me", text: "same", ts: 1, pending: true },
    { from: "me", text: "same", ts: 2, pending: true },
  ];
  const merged = mergeThreadMessages(server, local);
  assert.equal(merged.length, 2);
  assert.equal(merged.filter((m) => m.pending).length, 1);
});

test("confirmLocalMessage: POST response replaces the right pending message", () => {
  const local = [
    { from: "me", text: "hello", kind: "text", ts: 1, pending: true },
    { from: "them", text: "hey", ts: 2 },
  ];
  const confirmed = {
    id: 42,
    from: "me",
    text: "hello",
    kind: "text",
    ts: "2026-06-07T00:00:00.000Z",
  };
  const next = confirmLocalMessage(local, confirmed);
  assert.equal(next.length, 2);
  assert.equal(next[0].id, 42);
  assert.equal(next[0].pending, undefined);
});

test("confirmLocalMessage: POST response also replaces offline local copy", () => {
  const local = [
    {
      from: "me",
      text: "вернулось из офлайна",
      kind: "text",
      ts: 1,
      offline: true,
    },
  ];
  const confirmed = {
    id: 43,
    from: "me",
    text: "вернулось из офлайна",
    kind: "text",
    ts: "2026-06-07T00:00:00.000Z",
  };
  const next = confirmLocalMessage(local, confirmed);
  assert.equal(next.length, 1);
  assert.equal(next[0].id, 43);
  assert.equal(next[0].offline, undefined);
});

test("confirmLocalMessage: media messages match by kind and mediaUrl", () => {
  const next = confirmLocalMessage(
    [
      {
        from: "me",
        kind: "voice",
        mediaUrl: "https://cdn.example/a.webm",
        pending: true,
      },
    ],
    {
      id: 7,
      from: "me",
      kind: "voice",
      mediaUrl: "https://cdn.example/a.webm",
    },
  );
  assert.equal(next.length, 1);
  assert.equal(next[0].id, 7);
  assert.equal(next[0].pending, undefined);
});

test("settleLocalMessage: failed delivery does not stay pending forever", () => {
  const local = [
    { clientId: "a", from: "me", text: "one", pending: true },
    { clientId: "b", from: "me", text: "two", pending: true },
  ];
  const next = settleLocalMessage(local, "b", {
    pending: false,
    offline: true,
  });

  assert.equal(next[0].pending, true);
  assert.equal(next[1].pending, false);
  assert.equal(next[1].offline, true);
});
