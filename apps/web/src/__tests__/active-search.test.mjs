// Held-out офлайн-тесты новых фич: активный поиск, эмодзи/пасхалка, бот.
// Чистая логика — без сети/БД. Запуск: node __tests__/active-search.test.mjs
import assert from "node:assert";
import {
  softenText, canStartSearch, normalizeAudience, buildBroadcast,
  matchesAudience, notificationFor, inboxFor,
} from "../lib/activeSearch.js";
import { emojiForTopic, pickReward, EASTER_EGG_REWARDS } from "../lib/emoji.js";
import { isWeekend, inQuietHours, buildNudge } from "../lib/botRecommend.js";

let passed = 0;
function t(name, fn) { fn(); passed++; console.log("ok -", name); }

// --- softenText ---
t("soften: грубость -> мягко", () => {
  const s = softenText("Есть бутылка ВОДКИ, го бухать");
  assert.ok(!/водк/i.test(s), s);
  assert.ok(!/бухать/i.test(s), s);
});
t("soften: не строка -> ''", () => {
  assert.equal(softenText(null), "");
  assert.equal(softenText(123), "");
});
t("soften: обрезает длину", () => {
  assert.ok(softenText("a".repeat(300)).length <= 141);
});

// --- canStartSearch ---
t("start: 17 нельзя", () => assert.equal(canStartSearch({ age: 17, gender: "m" }).ok, false));
t("start: без пола нельзя", () => assert.equal(canStartSearch({ age: 22 }).ok, false));
t("start: ок", () => assert.equal(canStartSearch({ age: 22, gender: "f" }).ok, true));

// --- normalizeAudience ---
t("audience: дефолты", () => {
  const a = normalizeAudience({});
  assert.deepEqual(a.genders.slice().sort(), ["f", "m", "other"]);
  assert.equal(a.ageMin, 18);
  assert.ok(a.radiusM >= 300);
});
t("audience: инвертированный диапазон чинится", () => {
  const a = normalizeAudience({ ageMin: 50, ageMax: 30 });
  assert.ok(a.ageMax >= a.ageMin);
});

// --- buildBroadcast ---
const initiator = { id: "me", name: "Лёша", age: 24, gender: "m" };
t("broadcast: невалидная тема", () => {
  assert.equal(buildBroadcast({ initiator, topic: "xxx", text: "hi", audience: {} }).ok, false);
});
t("broadcast: собирается + смягчает + TTL", () => {
  const r = buildBroadcast({ initiator, topic: "drinks", text: "есть водка, го",
    audience: { genders: ["f"], ageMin: 18, ageMax: 30, radiusM: 1000 }, now: 1000 });
  assert.equal(r.ok, true);
  assert.ok(!/водк/i.test(r.broadcast.text));
  assert.ok(r.broadcast.expiresAt > r.broadcast.createdAt);
});

// --- matchesAudience ---
const bc = buildBroadcast({ initiator, topic: "drinks", text: "по бокальчику",
  audience: { genders: ["f"], ageMin: 20, ageMax: 28, radiusM: 1000 }, now: 1000 }).broadcast;
bc.initiatorLoc = { lat: 55.75, lng: 37.61 };
const recOk = { id: "u4", age: 23, gender: "f", activeTopics: ["drinks"], fuzzedLoc: { lat: 55.752, lng: 37.611 } };
t("match: подходит", () => assert.equal(matchesAudience(recOk, bc, { now: 2000 }), true));
t("match: не та тема", () =>
  assert.equal(matchesAudience({ ...recOk, activeTopics: ["walk"] }, bc, { now: 2000 }), false));
t("match: пол вне фильтра", () =>
  assert.equal(matchesAudience({ ...recOk, gender: "m" }, bc, { now: 2000 }), false));
t("match: возраст вне диапазона", () =>
  assert.equal(matchesAudience({ ...recOk, age: 40 }, bc, { now: 2000 }), false));
t("match: далеко", () =>
  assert.equal(matchesAudience({ ...recOk, fuzzedLoc: { lat: 56, lng: 38 } }, bc, { now: 2000 }), false));
t("match: сам инициатор исключён", () =>
  assert.equal(matchesAudience({ ...recOk, id: "me" }, bc, { now: 2000 }), false));
t("match: блок инициатора", () =>
  assert.equal(matchesAudience({ ...recOk, blockedIds: ["me"] }, bc, { now: 2000 }), false));
t("match: протух", () =>
  assert.equal(matchesAudience(recOk, bc, { now: bc.expiresAt + 1 }), false));

// --- notificationFor: ЗОНА, не точка ---
t("notif: зона без точных координат", () => {
  const n = notificationFor(bc, 700);
  assert.ok(/Лёша/.test(n.title));
  assert.ok(/м|км/.test(n.title));
  assert.ok(!/55\.|37\./.test(n.title + n.body));
});

// --- inbox sort ---
t("inbox: ближе выше", () => {
  const rec = { id: "u4", age: 23, gender: "f", activeTopics: ["drinks"], fuzzedLoc: { lat: 55.7505, lng: 37.6105 } };
  const near = { ...bc, initiatorLoc: { lat: 55.7506, lng: 37.6106 } };
  const far = { ...bc, initiatorLoc: { lat: 55.754, lng: 37.615 } };
  const box = inboxFor(rec, [far, near], { now: 2000 });
  assert.equal(box.length, 2);
  assert.ok((box[0].distanceM ?? 0) <= (box[1].distanceM ?? 0));
});

// --- emoji + reward ---
t("emoji: по теме", () => {
  assert.equal(emojiForTopic("sport"), "🏋️");
  assert.equal(emojiForTopic("nope"), "");
});
t("reward: rng=0 -> первый", () => assert.equal(pickReward(() => 0).id, EASTER_EGG_REWARDS[0].id));
t("reward: rng≈1 -> последний", () =>
  assert.equal(pickReward(() => 0.999999).id, EASTER_EGG_REWARDS[EASTER_EGG_REWARDS.length - 1].id));

// --- bot ---
t("bot: сб=выходной, пт=нет", () => {
  assert.equal(isWeekend(new Date(2026, 5, 6, 13, 0, 0)), true);
  assert.equal(isWeekend(new Date(2026, 5, 5, 13, 0, 0)), false);
});
t("bot: тихие часы", () => {
  assert.equal(inQuietHours(new Date(2026, 5, 6, 2, 0, 0)), true);
  assert.equal(inQuietHours(new Date(2026, 5, 6, 13, 0, 0)), false);
});
t("bot: выходной днём -> нудж", () => {
  const n = buildNudge({ topics: ["party"] }, new Date(2026, 5, 6, 13, 0, 0));
  assert.ok(n && /Выходные/.test(n.text), JSON.stringify(n));
});
t("bot: будни день -> молчит", () =>
  assert.equal(buildNudge({ topics: ["party"] }, new Date(2026, 5, 5, 13, 0, 0)), null));
t("bot: будни вечер -> нудж", () =>
  assert.ok(buildNudge({ topics: ["walk"] }, new Date(2026, 5, 5, 19, 0, 0))));
t("bot: тихие часы -> null", () =>
  assert.equal(buildNudge({ topics: ["party"] }, new Date(2026, 5, 6, 2, 0, 0)), null));
t("bot: opt-out -> null", () =>
  assert.equal(buildNudge({ topics: ["party"], botOptIn: false }, new Date(2026, 5, 6, 13, 0, 0)), null));

console.log(`\n${passed} active-search/emoji/bot tests passed`);
