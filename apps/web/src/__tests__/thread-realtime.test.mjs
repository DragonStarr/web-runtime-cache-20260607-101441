import test from "node:test";
import assert from "node:assert/strict";
import {
  THREAD_CONNECTION,
  normalizeThreadConnection,
  threadStreamUrl,
} from "../lib/threadRealtime.js";

test("threadStreamUrl encodes matchId for SSE subscription", () => {
  assert.equal(
    threadStreamUrl("user a:user/b"),
    "/api/messages/stream?matchId=user%20a%3Auser%2Fb",
  );
});

test("thread connection statuses stay internal and normalize safely", () => {
  assert.equal(normalizeThreadConnection(THREAD_CONNECTION.live), THREAD_CONNECTION.live);
  assert.equal(
    normalizeThreadConnection(THREAD_CONNECTION.restoring),
    THREAD_CONNECTION.restoring,
  );
  assert.equal(normalizeThreadConnection("unknown"), THREAD_CONNECTION.syncing);
});
