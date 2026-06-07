// Тесты логики админ-бота (lib/admin.js).
import assert from "node:assert";
import * as A from "../src/lib/admin.js";

let passed = 0;
function t(name, fn) {
  fn();
  passed++;
  console.log("ok -", name);
}

const DAY = 86400000;
const NOW = 1_750_000_000_000;

// --- доступ ---
t("parseAdminIds: запятые/пробелы", () => {
  assert.deepStrictEqual(A.parseAdminIds("1, 2  3,"), ["1", "2", "3"]);
  assert.deepStrictEqual(A.parseAdminIds(""), []);
});
t("isAdmin: строка/число/Set", () => {
  assert.strictEqual(A.isAdmin(7, ["7", "9"]), true);
  assert.strictEqual(A.isAdmin("7", new Set(["7"])), true);
  assert.strictEqual(A.isAdmin(8, ["7"]), false);
  assert.strictEqual(A.isAdmin(null, ["7"]), false);
});

// --- chunk ---
t("chunk: разбивка по размеру", () => {
  assert.deepStrictEqual(A.chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepStrictEqual(A.chunk([], 3), []);
});

// --- бан ---
t("applyBan/isBanned/liftBan immutable", () => {
  const s0 = {};
  const s1 = A.applyBan(s0, 42, { reason: "spam", byAdmin: 7 });
  assert.strictEqual(Object.keys(s0).length, 0); // старый не тронут
  assert.strictEqual(A.isBanned(s1, 42, NOW), true);
  const s2 = A.liftBan(s1, 42);
  assert.strictEqual(A.isBanned(s2, 42, NOW), false);
});
t("isBanned: временный бан истекает", () => {
  const s = A.applyBan({}, 1, { until: NOW + 1000 });
  assert.strictEqual(A.isBanned(s, 1, NOW), true);
  assert.strictEqual(A.isBanned(s, 1, NOW + 2000), false);
});

// --- рассылка ---
t("planBroadcast: opt-out + ban + дедуп", () => {
  const ban = A.applyBan({}, 3, {});
  const plan = A.planBroadcast([1, 2, 2, 3, 4], {
    optedOut: [2],
    banState: ban,
    now: NOW,
    maxConcurrent: 2,
  });
  assert.deepStrictEqual(plan.targets, ["1", "4"]);
  assert.strictEqual(plan.skippedOptedOut, 1);
  assert.strictEqual(plan.skippedBanned, 1);
  assert.strictEqual(plan.skippedDupe, 1);
  assert.deepStrictEqual(plan.batches, [["1", "4"]]);
});
t("planBroadcast: объекты {id}", () => {
  const plan = A.planBroadcast([{ id: 10 }, { id: 11 }], { now: NOW });
  assert.deepStrictEqual(plan.targets, ["10", "11"]);
});

// --- flood-wait / ошибки ---
t("floodWaitMs: уважает retry_after", () => {
  assert.strictEqual(A.floodWaitMs(5), 5250);
  assert.strictEqual(A.floodWaitMs(0, 0), 500);
  assert.strictEqual(A.floodWaitMs(0, 2), 2000);
  assert.ok(A.floodWaitMs(0, 100) <= 60000);
});
t("classifySendError: 429/403/400/500", () => {
  assert.strictEqual(A.classifySendError(429, 3).action, "retry");
  const blocked = A.classifySendError(403);
  assert.strictEqual(blocked.action, "drop");
  assert.strictEqual(blocked.removeUser, true);
  assert.strictEqual(A.classifySendError(400).action, "drop");
  assert.strictEqual(A.classifySendError(500).action, "retry");
});
t("summarizeBroadcast: сводка", () => {
  const s = A.summarizeBroadcast([
    { ok: true },
    { ok: false, removeUser: true, id: 9 },
    { ok: false, retried: true },
  ]);
  assert.strictEqual(s.sent, 1);
  assert.strictEqual(s.failed, 2);
  assert.strictEqual(s.blocked, 1);
  assert.strictEqual(s.retried, 1);
  assert.deepStrictEqual(s.removable, ["9"]);
});

// --- аудитория ---
t("audienceFilter: gender/verified/trust/active", () => {
  const users = [
    { id: 1, gender: "f", verified: true, trust: 3, lastActiveAt: NOW },
    { id: 2, gender: "m", verified: false, trust: 0, lastActiveAt: NOW },
    { id: 3, gender: "f", verified: true, trust: 1, lastActiveAt: NOW - 10 * DAY },
  ];
  assert.deepStrictEqual(
    A.audienceFilter(users, { gender: "f", verified: true }, NOW).map((u) => u.id),
    [1, 3],
  );
  assert.deepStrictEqual(
    A.audienceFilter(users, { activeWithinDays: 1 }, NOW).map((u) => u.id),
    [1, 2],
  );
  assert.deepStrictEqual(
    A.audienceFilter(users, { minTrust: 2 }, NOW).map((u) => u.id),
    [1],
  );
});

// --- репорты ---
t("addReport: дедуп одного репортёра", () => {
  let q = [];
  q = A.addReport(q, { reporterId: 1, targetId: 99 });
  q = A.addReport(q, { reporterId: 1, targetId: 99 }); // дубль — игнор
  q = A.addReport(q, { reporterId: 2, targetId: 99 });
  assert.strictEqual(q.length, 2);
  assert.strictEqual(A.distinctReporters(q, 99), 2);
});
t("shouldAutoBan: порог разных репортёров", () => {
  let q = [];
  for (let i = 0; i < 5; i++) q = A.addReport(q, { reporterId: i, targetId: 99 });
  assert.strictEqual(A.shouldAutoBan(q, 99), true);
  assert.strictEqual(A.shouldAutoBan(q, 99, 6), false);
});
t("resolveReport: снимает из open", () => {
  let q = A.addReport([], { id: "r1", reporterId: 1, targetId: 5 });
  q = A.resolveReport(q, "r1", "resolved");
  assert.strictEqual(q[0].status, "resolved");
  assert.strictEqual(A.distinctReporters(q, 5), 0);
});

// --- статистика ---
t("aggregateStats: счётчики", () => {
  const users = [
    { gender: "f", verified: true, photos: [1], createdAt: NOW - 2 * 3600000, lastActiveAt: NOW },
    { gender: "m", banned: true, createdAt: NOW - 3 * DAY, lastActiveAt: NOW - 5 * DAY },
    { gender: "x", createdAt: NOW - 100 * DAY },
  ];
  const s = A.aggregateStats(users, NOW);
  assert.strictEqual(s.total, 3);
  assert.strictEqual(s.active24h, 1);
  assert.strictEqual(s.new24h, 1);
  assert.strictEqual(s.new7d, 2);
  assert.strictEqual(s.banned, 1);
  assert.strictEqual(s.verified, 1);
  assert.strictEqual(s.withPhoto, 1);
  assert.strictEqual(s.byGender.f, 1);
  assert.strictEqual(s.byGender.unknown, 1);
});

// --- команды ---
t("parseAdminCommand: cmd+args+rest", () => {
  assert.deepStrictEqual(A.parseAdminCommand("/ban 42 spam here"), {
    cmd: "ban",
    args: ["42", "spam", "here"],
    rest: "42 spam here",
    raw: "/ban 42 spam here",
  });
  assert.strictEqual(A.parseAdminCommand("/stats@ryadom_bot").cmd, "stats");
  assert.strictEqual(A.parseAdminCommand("hello").cmd, null);
});
t("formatStats: включает цифры", () => {
  const str = A.formatStats(A.aggregateStats([{ gender: "f" }], NOW));
  assert.ok(str.includes("Всего: 1"));
});

console.log("\nadmin.test.mjs:", passed, "passed");
