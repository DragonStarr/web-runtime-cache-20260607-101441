// RECON reciprocal recommender — held-out тесты на наблюдаемые сигналы.
// Проверяем РЕАЛЬНУЮ логику взаимной доступности, а не моки:
//  - перегруженная «звезда» ранжируется НИЖЕ равного по интересам, но доступного;
//  - избирательный кандидат снижает взаимную доступность;
//  - без сигналов — поведение не меняется (обратная совместимость).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aggregateLikeSignals,
  deriveSignals,
  reciprocalAvailability,
  subscriptionPenalty,
  emptyCounts,
} from "../lib/reciprocalSignals.js";
import { reciprocalScore } from "../lib/matching.js";

const NOW = 1_700_000_000_000;

test("aggregateLikeSignals: считает входящие/исходящие like/skip", () => {
  const rows = [
    { liker_id: "a", target_id: "b", action: "like" },
    { liker_id: "a", target_id: "c", action: "skip" },
    { liker_id: "d", target_id: "b", action: "like" },
  ];
  const agg = aggregateLikeSignals(rows);
  assert.deepEqual(agg.get("a"), {
    inLikes: 0,
    inSeen: 0,
    outLikes: 1,
    outSeen: 2,
  });
  assert.deepEqual(agg.get("b"), {
    inLikes: 2,
    inSeen: 2,
    outLikes: 0,
    outSeen: 0,
  });
});

test("deriveSignals: холодный старт → нейтральные 0.5", () => {
  const s = deriveSignals(emptyCounts());
  assert.equal(s.popularity, 0.5);
  assert.equal(s.acceptance, 0.5);
  assert.equal(s.selectivity, 0.5);
});

test("subscriptionPenalty: перегруженный кандидат получает штраф < 1", () => {
  const fresh = subscriptionPenalty({ inLikes: 0 });
  const star = subscriptionPenalty({ inLikes: 500 });
  assert.equal(fresh, 1);
  assert.ok(star < fresh);
  assert.ok(star > 0);
});

test("reciprocalAvailability: избирательный кандидат отвечает реже", () => {
  const viewer = deriveSignals({
    inLikes: 5,
    inSeen: 10,
    outLikes: 5,
    outSeen: 10,
  });
  const liberal = deriveSignals({
    inLikes: 2,
    inSeen: 10,
    outLikes: 9,
    outSeen: 10,
  });
  const picky = deriveSignals({
    inLikes: 2,
    inSeen: 10,
    outLikes: 1,
    outSeen: 10,
  });
  const pLiberal = reciprocalAvailability(viewer, liberal);
  const pPicky = reciprocalAvailability(viewer, picky);
  assert.ok(
    pLiberal > pPicky,
    `либеральный ${pLiberal} > придирчивый ${pPicky}`,
  );
});

test("reciprocalAvailability: отсутствие сигналов → нейтрально 0.5", () => {
  assert.equal(reciprocalAvailability(null, null), 0.5);
});

test("reciprocalScore: перегруженная звезда ранжируется ниже доступного равного", () => {
  const interests = ["кофе", "бег", "книги"];
  const viewer = {
    interests,
    lastActive: NOW,
    signals: deriveSignals({
      inLikes: 4,
      inSeen: 10,
      outLikes: 5,
      outSeen: 10,
    }),
  };
  // Доступный: охотно лайкает в ответ, не перегружен.
  const available = {
    id: "av",
    interests,
    lastActive: NOW,
    signals: deriveSignals({
      inLikes: 3,
      inSeen: 12,
      outLikes: 8,
      outSeen: 10,
    }),
  };
  // Звезда: те же интересы/активность, но перегружена и придирчива.
  const star = {
    id: "st",
    interests,
    lastActive: NOW,
    signals: deriveSignals({
      inLikes: 400,
      inSeen: 420,
      outLikes: 1,
      outSeen: 20,
    }),
  };
  const sAvail = reciprocalScore(viewer, available, NOW);
  const sStar = reciprocalScore(viewer, star, NOW);
  assert.ok(sAvail > sStar, `доступный ${sAvail} > звезда ${sStar}`);
});

test("reciprocalScore: без сигналов поведение не меняется (обратная совместимость)", () => {
  const interests = ["кофе", "бег"];
  const viewer = { interests, lastActive: NOW };
  const cand = { id: "c", interests, lastActive: NOW };
  const s = reciprocalScore(viewer, cand, NOW);
  assert.ok(s > 0 && s <= 1);
});
