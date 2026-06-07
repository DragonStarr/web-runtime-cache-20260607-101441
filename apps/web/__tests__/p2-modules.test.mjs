// P2 «вау/масштаб»: presence-карта, circuit-breaker (устойчивость),
// feature-flags (kill-switch), платформенная абстракция (TMA/VK), видео-кружки.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isOnline,
  prunePresence,
  aggregatePresenceByCell,
  countOnlineNearby,
  PRESENCE_TTL_MS,
} from "../src/lib/presence.js";
import { createBreaker, BREAKER_STATES } from "../src/lib/circuitBreaker.js";
import { isEnabled, allFlags, bucketPercent } from "../src/lib/featureFlags.js";
import {
  detectPlatform,
  getLaunchParams,
  PLATFORM,
} from "../src/lib/platform.js";
import {
  validateCircleClip,
  squareCropParams,
  buildTranscodeJob,
} from "../src/lib/circleTranscode.js";

// ---------- presence ----------
test("presence: isOnline уважает TTL", () => {
  const now = 1_000_000;
  assert.equal(isOnline(now - 10_000, now), true);
  assert.equal(isOnline(now - PRESENCE_TTL_MS - 1, now), false);
  assert.equal(isOnline(null, now), false);
});

test("presence: prune убирает протухших", () => {
  const now = 1_000_000;
  const r = prunePresence(
    [
      { userId: "a", lastSeen: now - 5_000 },
      { userId: "b", lastSeen: now - 999_999 },
    ],
    now,
  );
  assert.equal(r.length, 1);
  assert.equal(r[0].userId, "a");
});

test("presence: агрегация по ячейкам с k-анонимностью", () => {
  const now = 1_000_000;
  // три рядом (одна ячейка), один далеко (своя ячейка)
  const base = { lat: 55.75, lng: 37.61 };
  const entries = [
    { userId: "a", ...base, lastSeen: now },
    { userId: "b", ...base, lastSeen: now },
    { userId: "c", ...base, lastSeen: now },
    { userId: "far", lat: 55.9, lng: 37.9, lastSeen: now },
  ];
  const cells = aggregatePresenceByCell(entries, { now, minK: 3 });
  assert.equal(cells.length, 1); // далёкая ячейка отсечена (count<3)
  assert.equal(cells[0].count, 3);
});

test("presence: дубли userId не накручивают count", () => {
  const now = 1_000_000;
  const e = { lat: 55.75, lng: 37.61, lastSeen: now };
  const cells = aggregatePresenceByCell(
    [
      { userId: "a", ...e },
      { userId: "a", ...e },
      { userId: "b", ...e },
    ],
    { now, minK: 1 },
  );
  assert.equal(cells[0].count, 2);
});

test("presence: countOnlineNearby по радиусу", () => {
  const now = 1_000_000;
  const center = { lat: 55.75, lng: 37.61 };
  const n = countOnlineNearby(
    center,
    [
      { lat: 55.7505, lng: 37.611, lastSeen: now },
      { lat: 55.95, lng: 37.95, lastSeen: now },
      { lat: 55.75, lng: 37.61, lastSeen: now - 999_999 },
    ],
    3000,
    { now },
  );
  assert.equal(n, 1);
});

// ---------- circuit breaker ----------
test("breaker: open после порога ошибок, затем half-open по cooldown", () => {
  const b = createBreaker({
    failureThreshold: 3,
    cooldownMs: 1000,
    successThreshold: 2,
  });
  assert.equal(b.getState(), BREAKER_STATES.CLOSED);
  b.onFailure(0);
  b.onFailure(0);
  b.onFailure(0);
  assert.equal(b.getState(), BREAKER_STATES.OPEN);
  assert.equal(b.canRequest(500), false); // в cooldown
  assert.equal(b.canRequest(1000), true); // -> half-open (пробный)
  assert.equal(b.getState(), BREAKER_STATES.HALF_OPEN);
  b.onSuccess();
  b.onSuccess();
  assert.equal(b.getState(), BREAKER_STATES.CLOSED);
});

test("breaker: ошибка в half-open снова открывает", () => {
  const b = createBreaker({ failureThreshold: 1, cooldownMs: 100 });
  b.onFailure(0);
  assert.equal(b.canRequest(100), true);
  b.onFailure(100);
  assert.equal(b.getState(), BREAKER_STATES.OPEN);
});

test("breaker: exec отдаёт fallback при открытой цепи", async () => {
  const b = createBreaker({ failureThreshold: 1, cooldownMs: 999999 });
  await assert.rejects(() => b.exec(() => Promise.reject(new Error("x"))));
  const r = await b.exec(
    () => Promise.resolve("live"),
    () => "fallback",
  );
  assert.equal(r, "fallback");
});

// ---------- feature flags ----------
test("flags: дефолты и env on/off", () => {
  assert.equal(
    isEnabled("presence_map", {}, () => undefined),
    true,
  );
  assert.equal(
    isEnabled("video_circles", {}, () => undefined),
    false,
  );
  assert.equal(
    isEnabled("video_circles", {}, () => "on"),
    true,
  );
  assert.equal(
    isEnabled("presence_map", {}, () => "off"),
    false,
  );
});

test("flags: процентная раскатка sticky по userId", () => {
  const env = () => "50";
  const a = isEnabled("vk_mini_app", { userId: "u1" }, env);
  const a2 = isEnabled("vk_mini_app", { userId: "u1" }, env);
  assert.equal(a, a2); // детерминированно
  assert.equal(
    isEnabled("vk_mini_app", { userId: "x" }, () => "100"),
    true,
  );
  assert.equal(
    isEnabled("vk_mini_app", { userId: "x" }, () => "0"),
    false,
  );
  assert.ok(bucketPercent("u1", "vk_mini_app") < 100);
});

// ---------- platform abstraction ----------
test("platform: детекция TMA/VK/web", () => {
  assert.equal(
    detectPlatform({ telegramWebApp: { initData: "x" } }),
    PLATFORM.TELEGRAM,
  );
  assert.equal(
    detectPlatform({ search: "?vk_app_id=123&sign=abc" }),
    PLATFORM.VK,
  );
  assert.equal(detectPlatform({ search: "", hash: "" }), PLATFORM.WEB);
});

test("platform: launch params из нужного источника", () => {
  const tg = getLaunchParams({
    telegramWebApp: { initData: "auth_date=1&hash=h" },
  });
  assert.equal(tg.platform, PLATFORM.TELEGRAM);
  assert.equal(tg.initData, "auth_date=1&hash=h");
  const vk = getLaunchParams({ search: "?vk_app_id=1&sign=s" });
  assert.equal(vk.platform, PLATFORM.VK);
  assert.equal(vk.initData, "vk_app_id=1&sign=s");
});

// ---------- circle transcode ----------
test("circle: валидация длительности/размера/MIME", () => {
  assert.equal(
    validateCircleClip({ durationMs: 5000, bytes: 1000, mime: "video/mp4" }).ok,
    true,
  );
  const bad = validateCircleClip({
    durationMs: 99999,
    bytes: 99 * 1024 * 1024,
    mime: "image/png",
  });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors.sort(), ["bad_mime", "too_big", "too_long"]);
  assert.equal(validateCircleClip(null).ok, false);
});

test("circle: квадратная обрезка по центру", () => {
  const c = squareCropParams(1920, 1080, 400);
  assert.equal(c.side, 1080);
  assert.equal(c.x, 420);
  assert.equal(c.y, 0);
  assert.equal(c.filter, "crop=1080:1080:420:0,scale=400:400");
  const job = buildTranscodeJob("in.mp4", { width: 1080, height: 1920 });
  assert.equal(job.type, "circle_transcode");
  assert.equal(job.output.size, 400);
  assert.ok(job.ffmpeg.includes("+faststart"));
});
