// Тесты логики админ-модерации (чистые функции lib/admin) — анти-«бан-бомбинг»,
// истечение временного бана, гейт по ADMIN_IDS. Бизнес-инварианты роутов
// /api/admin и /api/reports проверяются здесь без сети/БД.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addReport,
  distinctReporters,
  shouldAutoBan,
  resolveReport,
  applyBan,
  liftBan,
  isBanned,
  isAdmin,
  parseAdminIds,
} from "../src/lib/admin.js";

test("анти-бан-бомбинг: один репортёр не накручивает счётчик", () => {
  let q = [];
  // один и тот же репортёр шлёт 5 жалоб на одну цель
  for (let i = 0; i < 5; i++) {
    q = addReport(q, {
      reporterId: "spammer",
      targetId: "victim",
      reason: "x",
    });
  }
  assert.equal(distinctReporters(q, "victim"), 1);
  assert.equal(shouldAutoBan(q, "victim", 5), false);
});

test("авто-бан срабатывает по 5 РАЗНЫМ репортёрам", () => {
  let q = [];
  for (let i = 0; i < 5; i++) {
    q = addReport(q, { reporterId: "u" + i, targetId: "bad", reason: "spam" });
  }
  assert.equal(distinctReporters(q, "bad"), 5);
  assert.equal(shouldAutoBan(q, "bad", 5), true);
});

test("resolve убирает жалобу из открытой очереди", () => {
  let q = addReport([], {
    id: "r1",
    reporterId: "a",
    targetId: "t",
    reason: "x",
  });
  q = resolveReport(q, "r1");
  assert.equal(distinctReporters(q, "t"), 0);
});

test("перманентный бан активен всегда", () => {
  const state = applyBan({}, "u1", {
    reason: "abuse",
    byAdmin: "admin",
    at: 1000,
  });
  assert.equal(isBanned(state, "u1", 999999999), true);
});

test("временный бан истекает после until", () => {
  const now = 1_000_000;
  const state = applyBan({}, "u2", {
    reason: "temp",
    byAdmin: "admin",
    at: now,
    until: now + 60_000,
  });
  assert.equal(isBanned(state, "u2", now + 30_000), true); // внутри окна
  assert.equal(isBanned(state, "u2", now + 120_000), false); // после окна
});

test("liftBan снимает бан", () => {
  let state = applyBan({}, "u3", { reason: "x", byAdmin: "a", at: 1 });
  state = liftBan(state, "u3");
  assert.equal(isBanned(state, "u3", Date.now()), false);
});

test("гейт ADMIN_IDS: только перечисленные id — админы", () => {
  const ids = parseAdminIds("123, 456  789");
  assert.equal(isAdmin("123", ids), true);
  assert.equal(isAdmin("789", ids), true);
  assert.equal(isAdmin("999", ids), false);
  // пустой список — никто не админ (fail-closed)
  assert.equal(isAdmin("123", parseAdminIds("")), false);
});

test("ban-state из строк БД: истёкший until == не забанен", () => {
  // эмулируем построение state как в utils/bans.js isUserBanned
  const now = Date.now();
  const fromRow = (until) => ({
    u: { reason: "r", byAdmin: "a", at: now - 1000, until },
  });
  assert.equal(isBanned(fromRow(now + 10_000), "u", now), true);
  assert.equal(isBanned(fromRow(now - 10_000), "u", now), false);
  assert.equal(isBanned(fromRow(null), "u", now), true); // перманент
});
