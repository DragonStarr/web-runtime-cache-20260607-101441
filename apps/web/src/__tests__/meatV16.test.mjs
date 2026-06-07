import test from "node:test";
import assert from "node:assert/strict";

import { resolveHapticPattern, HAPTIC_PATTERNS } from "../lib/haptics.js";
import {
  haversineMeters,
  speedMetersPerSec,
  kmh,
  classifyMovement,
  movementFromTrack,
  formatSpeed,
} from "../lib/movement.js";
import { batteryLabel, batteryTone, isLowBattery, clampLevel } from "../lib/battery.js";
import { sortCandidates, SORT_MODES } from "../lib/sort.js";
import { parseMuteInput, isMuted, filterMuted } from "../lib/mute.js";
import { inQuietHours, shouldNotify } from "../lib/quietHours.js";
import { profileCompleteness, nextProfileTip } from "../lib/profileMeter.js";

test("haptics: known kind -> its pattern, unknown -> tap", () => {
  assert.deepEqual(resolveHapticPattern("sticker"), HAPTIC_PATTERNS.sticker);
  assert.deepEqual(resolveHapticPattern("nope"), HAPTIC_PATTERNS.tap);
});

test("movement: haversine ~111km per degree lat", () => {
  const d = haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
  assert.ok(Math.abs(d - 111195) < 500, `got ${d}`);
});

test("movement: speed + classify walking", () => {
  // ~1.39 m/s = 5 km/h over 10s
  const p1 = { lat: 0, lng: 0, t: 0 };
  const p2 = { lat: 0, lng: 0.000125, t: 10000 };
  const ms = speedMetersPerSec(p1, p2);
  const mode = classifyMovement(kmh(ms));
  assert.equal(mode.id, "walk", `kmh=${kmh(ms)} mode=${mode.id}`);
});

test("movement: still when no track / single point", () => {
  assert.equal(movementFromTrack([]).id, "still");
  assert.equal(movementFromTrack([{ lat: 1, lng: 1, t: 0 }]).id, "still");
});

test("movement: classify drive at 90 km/h", () => {
  assert.equal(classifyMovement(90).id, "drive");
  assert.equal(formatSpeed(0.4), "на месте");
  assert.equal(formatSpeed(12), "~12 км/ч");
});

test("battery: label/tone/low", () => {
  assert.equal(batteryLabel(0.5), "50%");
  assert.equal(batteryLabel(null), null);
  assert.equal(clampLevel(1.5), 1);
  assert.equal(batteryTone(0.1), "danger");
  assert.equal(batteryTone(0.3), "warning");
  assert.equal(batteryTone(0.8), "ok");
  assert.ok(isLowBattery(0.1));
  assert.ok(!isLowBattery(0.5));
});

test("sort: near/compat/online modes", () => {
  const list = [
    { url: "a", distance: 500, compat: 40, lastActive: 10, score: 0.4 },
    { url: "b", distance: 100, compat: 90, lastActive: 99, score: 0.9 },
    { url: "c", distance: 800, compat: 60, lastActive: 50, score: 0.6 },
  ];
  assert.equal(sortCandidates(list, "near")[0].url, "b");
  assert.equal(sortCandidates(list, "compat")[0].url, "b");
  assert.equal(sortCandidates(list, "online")[0].url, "b");
  assert.equal(sortCandidates(list, "smart")[0].url, "b");
  assert.ok(SORT_MODES.length >= 4);
});

test("mute: parse + filter", () => {
  const list = parseMuteInput("Реклама, крипто\nКрипто");
  assert.deepEqual(list, ["реклама", "крипто"]);
  assert.ok(isMuted("Куплю крипто дёшево", list));
  assert.ok(!isMuted("Пойдём гулять", list));
  const posts = [{ text: "крипто памп" }, { text: "кофе?" }];
  assert.equal(filterMuted(posts, list).length, 1);
});

test("quietHours: overnight window + safety bypass", () => {
  const night = new Date("2026-06-05T02:00:00");
  const day = new Date("2026-06-05T14:00:00");
  assert.ok(inQuietHours(night, { startHour: 23, endHour: 8 }));
  assert.ok(!inQuietHours(day, { startHour: 23, endHour: 8 }));
  assert.ok(!shouldNotify("like", { now: night.getTime(), startHour: 23, endHour: 8 }));
  assert.ok(shouldNotify("safety", { now: night.getTime(), startHour: 23, endHour: 8 }));
});

test("profileMeter: completeness + next tip", () => {
  const empty = profileCompleteness({});
  assert.equal(empty.percent, 0);
  assert.equal(nextProfileTip({}), "Имя");
  const full = profileCompleteness({
    name: "Аня",
    age: 24,
    photo: "x",
    photos: ["a", "b", "c"],
    bio: "люблю кофе и горы",
    interests: ["Кофе", "Горы", "Бег"],
    topic: "sport",
  });
  assert.equal(full.percent, 100);
  assert.ok(full.complete);
  assert.equal(nextProfileTip(full ? { name: "Аня" } : {}), "Возраст");
});
