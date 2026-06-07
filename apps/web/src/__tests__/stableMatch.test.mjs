import { test } from "node:test";
import assert from "node:assert/strict";
import { galeShapley, isStable } from "../lib/stableMatch.js";

test("классический 3x3 — стабильное паросочетание", () => {
  const proposers = { A: ["X", "Y", "Z"], B: ["Y", "X", "Z"], C: ["X", "Y", "Z"] };
  const receivers = { X: ["B", "A", "C"], Y: ["A", "B", "C"], Z: ["A", "B", "C"] };
  const { engaged, pairs } = galeShapley(proposers, receivers);
  assert.equal(pairs.length, 3);
  assert.equal(isStable(proposers, receivers, engaged), true);
});

test("равные размеры и полные предпочтения — все в парах", () => {
  const proposers = { A: ["X", "Y"], B: ["Y", "X"] };
  const receivers = { X: ["A", "B"], Y: ["B", "A"] };
  const { pairs, engaged } = galeShapley(proposers, receivers);
  assert.equal(pairs.length, 2);
  assert.equal(isStable(proposers, receivers, engaged), true);
});

test("конкуренция за одного — лучший претендент побеждает", () => {
  const proposers = { A: ["X"], B: ["X"] };
  const receivers = { X: ["B", "A"] };
  const { engaged } = galeShapley(proposers, receivers);
  assert.equal(engaged.X, "B");
});

test("несуществующий ресивер в предпочтениях не ломает алгоритм", () => {
  const proposers = { A: ["Q", "X"] };
  const receivers = { X: ["A"] };
  const { engaged } = galeShapley(proposers, receivers);
  assert.equal(engaged.X, "A");
});

test("ресивер не ранжирует претендента — пара не создаётся", () => {
  const proposers = { A: ["X"] };
  const receivers = { X: ["B"] };
  const { engaged } = galeShapley(proposers, receivers);
  assert.equal(engaged.X, undefined);
});
