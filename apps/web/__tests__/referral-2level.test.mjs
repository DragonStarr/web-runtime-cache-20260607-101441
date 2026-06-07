// 2-уровневая рефералка: агрегация заработка по уровням (L1+L2).
// Раньше партнёрский дашборд считал только прямые (L1) рефералы — L2-доход был невидим.
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitEarningsByTier } from "../src/lib/commission.js";

test("splitEarningsByTier: считает оба уровня в итоге", () => {
  const r = splitEarningsByTier([
    { tier: 1, n: 3, stars: 100 },
    { tier: 2, n: 2, stars: 21 },
  ]);
  assert.equal(r.l1Stars, 100);
  assert.equal(r.l1Count, 3);
  assert.equal(r.l2Stars, 21);
  assert.equal(r.l2Count, 2);
  assert.equal(r.totalStars, 121);
});

test("splitEarningsByTier: только L1", () => {
  const r = splitEarningsByTier([{ tier: 1, n: 1, stars: 50 }]);
  assert.equal(r.l1Stars, 50);
  assert.equal(r.l2Stars, 0);
  assert.equal(r.totalStars, 50);
});

test("splitEarningsByTier: только L2 (реферал реферала купил)", () => {
  const r = splitEarningsByTier([{ tier: 2, n: 1, stars: 7 }]);
  assert.equal(r.l1Stars, 0);
  assert.equal(r.l2Stars, 7);
  assert.equal(r.totalStars, 7);
});

test("splitEarningsByTier: пусто и мусор — нули, не падает", () => {
  assert.deepEqual(splitEarningsByTier([]).totalStars, 0);
  assert.deepEqual(splitEarningsByTier(null).totalStars, 0);
  // неизвестный tier игнорируется
  const r = splitEarningsByTier([{ tier: 3, n: 9, stars: 999 }]);
  assert.equal(r.totalStars, 0);
});

test("splitEarningsByTier: дробные звёзды округляются до 2 знаков", () => {
  const r = splitEarningsByTier([
    { tier: 1, n: 1, stars: 10.005 },
    { tier: 2, n: 1, stars: 0.014 },
  ]);
  assert.equal(r.l1Stars, 10.01);
  assert.equal(r.l2Stars, 0.01);
  assert.equal(r.totalStars, 10.02);
});
