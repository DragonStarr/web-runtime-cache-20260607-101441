// Движок совместимости по вопросам — held-out тесты (реальные инварианты, без моков).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  QUESTION_BANK,
  normalizeAnswers,
  directionScore,
  answerCompatibility,
  combinedCompatibility,
} from "../lib/compatibility.js";

const Q = QUESTION_BANK;
const opt = (i, j) => Q[i].options[j];

test("normalizeAnswers: отбрасывает невалидные id/варианты", () => {
  const a = normalizeAnswers({
    [Q[0].id]: { choice: opt(0, 0), importance: "very" },
    nope: { choice: "x" },
    [Q[1].id]: { choice: "нет такого" },
    [Q[2].id]: { choice: opt(2, 0) },
  });
  assert.equal(Object.keys(a).length, 2);
  assert.equal(a[Q[0].id].importance, "very");
  // важность по умолчанию
  assert.equal(a[Q[2].id].importance, "somewhat");
});

test("directionScore: null при отсутствии общих взвешенных вопросов", () => {
  assert.equal(directionScore({}, {}), null);
  const me = { [Q[0].id]: { choice: opt(0, 0), importance: "ignore" } };
  const them = { [Q[0].id]: { choice: opt(0, 0), importance: "very" } };
  // у me важность ignore (вес 0) → null
  assert.equal(directionScore(me, them), null);
});

test("answerCompatibility: полное совпадение = 100%", () => {
  const ans = {
    [Q[0].id]: { choice: opt(0, 0), importance: "very" },
    [Q[1].id]: { choice: opt(1, 1), importance: "somewhat" },
  };
  const r = answerCompatibility(ans, ans);
  assert.equal(r.percent, 100);
  assert.equal(r.answered, 2);
  assert.equal(r.agree.length, 2);
  assert.equal(r.differ.length, 0);
});

test("answerCompatibility: разные ответы → differ и низкий процент", () => {
  const me = {
    [Q[0].id]: { choice: opt(0, 0), importance: "very" },
    [Q[1].id]: { choice: opt(1, 0), importance: "very" },
  };
  const them = {
    [Q[0].id]: { choice: opt(0, 0), importance: "very" },
    [Q[1].id]: { choice: opt(1, 2), importance: "very" },
  };
  const r = answerCompatibility(me, them);
  assert.equal(r.answered, 2);
  assert.equal(r.agree.length, 1);
  assert.equal(r.differ.length, 1);
  assert.ok(r.percent > 0 && r.percent < 100);
});

test("answerCompatibility: важность влияет на вес несовпадения", () => {
  // Несовпадение по «a_little» важному вопросу бьёт меньше, чем по «very».
  const agreeQ = { choice: opt(0, 0), importance: "very" };
  const meSoft = {
    [Q[0].id]: agreeQ,
    [Q[1].id]: { choice: opt(1, 0), importance: "a_little" },
  };
  const meHard = {
    [Q[0].id]: agreeQ,
    [Q[1].id]: { choice: opt(1, 0), importance: "very" },
  };
  const them = {
    [Q[0].id]: agreeQ,
    [Q[1].id]: { choice: opt(1, 2), importance: "very" },
  };
  const soft = answerCompatibility(meSoft, them).percent;
  const hard = answerCompatibility(meHard, them).percent;
  assert.ok(soft > hard, `мягкое ${soft} > жёсткое ${hard}`);
});

test("combinedCompatibility: fallback на интересы при нехватке ответов", () => {
  const r = combinedCompatibility(0.8, { percent: 20, answered: 1 });
  assert.equal(r.usedAnswers, false);
  assert.equal(r.percent, 80);
});

test("combinedCompatibility: бленд при достаточных ответах", () => {
  const r = combinedCompatibility(0.8, { percent: 40, answered: 4 });
  assert.equal(r.usedAnswers, true);
  // 80*0.5 + 40*0.5 = 60
  assert.equal(r.percent, 60);
});

test("combinedCompatibility: пустые данные не падают", () => {
  const r = combinedCompatibility(0, null);
  assert.equal(r.percent, 0);
  assert.equal(r.usedAnswers, false);
});
