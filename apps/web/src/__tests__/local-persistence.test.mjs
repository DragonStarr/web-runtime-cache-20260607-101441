import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOCAL_STATE_VERSION,
  sanitizeLocalSnapshot,
  snapshotForLocalStorage,
} from "../lib/localPersistence.js";

test("local persistence never stores exact coordinates", () => {
  const snapshot = snapshotForLocalStorage({
    screen: "main",
    tab: "map",
    topic: "sport",
    filters: { ageMin: 24, ageMax: 30, radius: 6000 },
    filtersTouched: true,
    theme: "dark",
    me: { id: "me", name: "Тест" },
    geo: {
      granted: true,
      ghostMode: false,
      whoCanSee: "all",
      trueLoc: { lat: 55.7558, lng: 37.6173 },
      fuzzedLoc: { lat: 55.75, lng: 37.61 },
      cell: "8911aa",
      epsilon: 0.005,
    },
    posts: [],
    matches: [],
    chats: {},
    likes: {},
    blocked: [],
    reviews: {},
  });

  assert.equal(snapshot.version, LOCAL_STATE_VERSION);
  assert.equal(snapshot.state.geo.trueLoc, null);

  const restored = sanitizeLocalSnapshot(snapshot);
  assert.equal(restored.screen, "main");
  assert.equal(restored.tab, "map");
  assert.equal(restored.geo.trueLoc, null);
  assert.deepEqual(restored.geo.fuzzedLoc, { lat: 55.75, lng: 37.61 });
});

test("local persistence falls back from invalid saved navigation", () => {
  const restored = sanitizeLocalSnapshot({
    version: LOCAL_STATE_VERSION,
    state: { screen: "broken", tab: "broken", geo: { trueLoc: { lat: 1, lng: 2 } } },
  });
  assert.equal(restored.screen, "splash");
  assert.equal(restored.tab, "map");
  assert.equal(restored.geo.trueLoc, null);
});

test("local persistence ignores incompatible versions", () => {
  assert.equal(sanitizeLocalSnapshot({ version: 999, state: {} }), null);
});

test("local persistence does not restore stale pending messages", () => {
  const snapshot = snapshotForLocalStorage({
    screen: "main",
    tab: "matches",
    chats: {
      p1: [{ from: "me", text: "hello", pending: true, ts: 1 }],
    },
  });
  assert.equal(snapshot.state.chats.p1[0].pending, false);
  assert.equal(snapshot.state.chats.p1[0].offline, true);

  const restored = sanitizeLocalSnapshot({
    version: LOCAL_STATE_VERSION,
    state: {
      screen: "main",
      tab: "matches",
      chats: {
        p1: [{ from: "me", text: "old", pending: true, ts: 1 }],
      },
    },
  });

  assert.equal(restored.chats.p1[0].pending, false);
  assert.equal(restored.chats.p1[0].offline, true);
});
