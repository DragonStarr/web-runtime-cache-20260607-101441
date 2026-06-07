import assert from "node:assert";
import {
  honestNearbyLine,
  buildNudge,
  canSendNudge,
  nextNudgeFor,
  backoffMultiplier,
  MIN_REAL_COUNT_TO_SHOW,
  FREQUENCY,
  QUIET_HOURS,
} from "../src/lib/nudges.js";

let passed = 0;
function t(name, fn) { fn(); passed++; }

const HOUR = 3600e3;
const DAY = 86400e3;
// День в 14:00 по локальному времени (вне тихих часов), чтобы тесты были стабильны.
function at(hour) { const d = new Date(2026, 5, 5, hour, 0, 0, 0); return d.getTime(); }
const NOON = at(14);

// ---- honestNearbyLine: НИКОГДА не врём про числа ----
t("honestNearbyLine: нет числа => формулировка через возможность", () => {
  const s = honestNearbyLine(undefined);
  assert.ok(/могли появиться/.test(s));
  assert.ok(!/\d/.test(s), "не должно быть цифр");
});
t("honestNearbyLine: маленькое реальное число не показывается (анти-накрутка)", () => {
  const s = honestNearbyLine(MIN_REAL_COUNT_TO_SHOW - 1);
  assert.ok(!/\d/.test(s));
});
t("honestNearbyLine: большое реальное число показывается честно", () => {
  const s = honestNearbyLine(7);
  assert.ok(/7/.test(s));
});

// ---- buildNudge: событийные нуджи требуют реального события ----
t("buildNudge: new_match без eventReal => отказ", () => {
  const r = buildNudge("new_match", {});
  assert.equal(r.ok, false);
  assert.equal(r.reason, "no_real_event");
});
t("buildNudge: new_match с eventReal => сообщение", () => {
  const r = buildNudge("new_match", { eventReal: true, name: "Аня", seed: 0 });
  assert.equal(r.ok, true);
  assert.ok(r.title && r.body);
  assert.ok(/Аня/.test(r.body));
  assert.ok(r.deepLink.includes("matches"));
});
t("buildNudge: неизвестный тип => отказ", () => {
  assert.equal(buildNudge("nope", {}).ok, false);
});
t("buildNudge: comeback без числа — честно, без цифр", () => {
  const r = buildNudge("comeback", { seed: 0 });
  assert.equal(r.ok, true);
  assert.ok(!/\d/.test(r.body));
});

// ---- canSendNudge: тихие часы / лимиты / бэк-офф ----
t("canSendNudge: тихие часы блокируют", () => {
  const r = canSendNudge({ sentHistory: [] }, at(2));
  assert.equal(r.ok, false);
  assert.equal(r.reason, "quiet_hours");
});
t("canSendNudge: днём без истории => можно", () => {
  assert.equal(canSendNudge({ sentHistory: [] }, NOON).ok, true);
});
t("canSendNudge: minGap блокирует слишком частые", () => {
  const r = canSendNudge({ sentHistory: [NOON - 2 * HOUR] }, NOON);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "too_soon");
});
t("canSendNudge: дневной лимит", () => {
  // одно сообщение чуть раньше, но в пределах суток и за minGap => упрёмся в daily_cap
  const r = canSendNudge({ sentHistory: [NOON - 21 * HOUR] }, NOON);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "daily_cap");
});
t("canSendNudge: optedOut", () => {
  assert.equal(canSendNudge({ optedOut: true }, NOON).reason, "opted_out");
});
t("backoffMultiplier: растёт и глушит после 5 игноров", () => {
  assert.equal(backoffMultiplier(0), 1);
  assert.equal(backoffMultiplier(1), 1.5);
  assert.equal(backoffMultiplier(3), 3);
  assert.equal(backoffMultiplier(5), 0);
});
t("canSendNudge: полный бэк-офф после 5 игноров", () => {
  assert.equal(canSendNudge({ sentHistory: [], consecutiveIgnored: 5 }, NOON).reason, "backoff_muted");
});

// ---- nextNudgeFor: приоритеты ----
t("nextNudgeFor: реальный мэтч выше ре-энгейджмента", () => {
  const r = nextNudgeFor({
    sentHistory: [],
    pendingMatch: { name: "Кира" },
    lastActiveAt: NOON - 10 * DAY,
    profileIncomplete: true,
  }, NOON);
  assert.ok(r && r.type === "new_match");
});
t("nextNudgeFor: нет событий и недавно заходил => null", () => {
  const r = nextNudgeFor({ sentHistory: [], lastActiveAt: NOON - HOUR }, NOON);
  assert.equal(r, null);
});
t("nextNudgeFor: давно не заходил => честный comeback без цифр", () => {
  const r = nextNudgeFor({ sentHistory: [], lastActiveAt: NOON - 5 * DAY }, NOON);
  assert.ok(r && r.type === "comeback");
  assert.ok(!/\d/.test(r.body));
});
t("nextNudgeFor: тихие часы => null даже при событии", () => {
  const r = nextNudgeFor({ sentHistory: [], pendingMatch: { name: "X" } }, at(3));
  assert.equal(r, null);
});
t("nextNudgeFor: gender_missing попадает когда нет событий", () => {
  const r = nextNudgeFor({ sentHistory: [], genderMissing: true, lastActiveAt: NOON }, NOON);
  assert.ok(r && r.type === "gender_missing");
});

console.log(`nudges.test.mjs: ${passed} passed`);
