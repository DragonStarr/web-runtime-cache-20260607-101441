import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeHeartbeatCenter } from "../lib/presence.js";
import { H3_RESOLUTION, latLngToCell, nearbyCells } from "../lib/geo.js";

test("presence heartbeat keeps the same client-stable fuzzed center", () => {
  const center = { lat: 55.751, lng: 37.618 };
  assert.deepEqual(normalizeHeartbeatCenter(center), normalizeHeartbeatCenter(center));
});

test("presence heartbeat rejects invalid coordinates", () => {
  assert.equal(normalizeHeartbeatCenter({ lat: "x", lng: 37.6 }), null);
  assert.equal(normalizeHeartbeatCenter({ lat: 91, lng: 37.6 }), null);
  assert.equal(normalizeHeartbeatCenter({ lat: 55.7, lng: 181 }), null);
});

test("geo cell uses h3-js instead of the old g8 stub", () => {
  const cell = latLngToCell(55.7558, 37.6173);
  assert.equal(H3_RESOLUTION, 8);
  assert.match(cell, /^[0-9a-f]{15}$/);
  assert.doesNotMatch(cell, /^g8_/);
  assert.ok(nearbyCells(cell, 1).includes(cell));
});
