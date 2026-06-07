// Реальные тесты чистой логики «Рядом».
// Запуск: node /data/tests/logic.test.mjs
const SRC = "../src/lib";
const {
  interestSimilarity,
  activityScore,
  reciprocalScore,
  rankCandidates,
} = await import(`${SRC}/matching.js`);
const {
  haversine,
  planarLaplace,
  zoneRadius,
  latLngToCell,
  formatZone,
  MOSCOW,
  MIN_K,
} = await import(`${SRC}/geo.js`);
const { quickRuleCheck } = await import(`${SRC}/moderation.js`);

let pass = 0,
  fail = 0;
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function ok(name, cond, extra = "") {
  if (cond) {
    pass++;
    console.log("  ✓ " + name);
  } else {
    fail++;
    console.log("  ✗ " + name + (extra ? "  -> " + extra : ""));
  }
}
function group(t) {
  console.log("\n# " + t);
}

// ---------- matching.interestSimilarity ----------
group("matching.interestSimilarity");
ok("identical sets = 1", approx(interestSimilarity(["a", "b"], ["a", "b"]), 1));
ok("disjoint sets = 0", interestSimilarity(["a"], ["b"]) === 0);
ok("empty viewer = 0", interestSimilarity([], ["a"]) === 0);
ok("empty candidate = 0", interestSimilarity(["a"], []) === 0);
ok(
  "partial 1/sqrt(1*2) ≈ 0.7071",
  approx(interestSimilarity(["a"], ["a", "b"]), 1 / Math.sqrt(2), 1e-4),
);
ok(
  "symmetric",
  approx(
    interestSimilarity(["a", "b", "c"], ["b", "c"]),
    interestSimilarity(["b", "c"], ["a", "b", "c"]),
  ),
);
ok("result within [0,1]", (() => {
  const v = interestSimilarity(["a", "b", "c", "d"], ["a", "x", "y"]);
  return v >= 0 && v <= 1;
})());

// ---------- matching.activityScore ----------
group("matching.activityScore");
const now = 1_000_000_000_000;
ok("≤1h => 1", activityScore(now - 0.5 * 3.6e6, now) === 1);
ok("≤24h => 0.8", activityScore(now - 12 * 3.6e6, now) === 0.8);
ok("≤72h => 0.55", activityScore(now - 48 * 3.6e6, now) === 0.55);
ok("≤7d => 0.3", activityScore(now - 100 * 3.6e6, now) === 0.3);
ok(">7d => 0.1", activityScore(now - 1000 * 3.6e6, now) === 0.1);
ok("monotonic non-increasing", (() => {
  const xs = [0.5, 12, 48, 100, 1000].map((h) => activityScore(now - h * 3.6e6, now));
  return xs.every((v, i) => i === 0 || v <= xs[i - 1]);
})());

// ---------- matching.reciprocalScore ----------
group("matching.reciprocalScore");
const A = { id: "A", interests: ["a", "b", "c"], lastActive: now };
const B = { id: "B", interests: ["a", "b", "c"], lastActive: now };
const C = { id: "C", interests: ["x", "y", "z"], lastActive: now - 1000 * 3.6e6 };
const rAB = reciprocalScore(A, B, now);
const rAC = reciprocalScore(A, C, now);
ok("shared+active scores higher than disjoint+stale", rAB > rAC, `rAB=${rAB.toFixed(3)} rAC=${rAC.toFixed(3)}`);
ok("score within [0,1]", rAB >= 0 && rAB <= 1, String(rAB));
ok("reciprocal harmonic <= max directional", rAB <= 1);
ok("zero interests + dead => low", reciprocalScore({ id: "x", interests: [], lastActive: 0 }, C, now) < 0.2);

// ---------- matching.rankCandidates ----------
group("matching.rankCandidates");
const viewer = { id: "me", interests: ["a", "b"], lastActive: now };
const pool = [
  { id: "me", interests: ["a", "b"], lastActive: now, age: 25, topic: "walk", ghostMode: false, distance: 100 },
  { id: "ghost", interests: ["a", "b"], lastActive: now, age: 25, topic: "walk", ghostMode: true, distance: 100 },
  { id: "young", interests: ["a"], lastActive: now, age: 16, topic: "walk", ghostMode: false, distance: 100 },
  { id: "good", interests: ["a", "b"], lastActive: now, age: 27, topic: "walk", ghostMode: false, distance: 100 },
  { id: "meh", interests: ["z"], lastActive: now - 1000 * 3.6e6, age: 30, topic: "walk", ghostMode: false, distance: 100 },
  { id: "otherTopic", interests: ["a", "b"], lastActive: now, age: 27, topic: "sport", ghostMode: false, distance: 100 },
  { id: "far", interests: ["a", "b"], lastActive: now, age: 27, topic: "walk", ghostMode: false, distance: 99999 },
];
const ranked = rankCandidates(viewer, pool, { topic: "walk", maxRadiusM: 5000, now });
const ids = ranked.map((r) => r.id);
ok("excludes self", !ids.includes("me"));
ok("excludes ghost", !ids.includes("ghost"));
ok("excludes under-18", !ids.includes("young"));
ok("excludes other topic", !ids.includes("otherTopic"));
ok("excludes beyond radius", !ids.includes("far"));
ok("keeps good + meh", ids.includes("good") && ids.includes("meh"));
ok("sorted desc by score", (() => ranked.every((r, i) => i === 0 || ranked[i - 1].score >= r.score))());
ok("good ranked above meh", ids.indexOf("good") < ids.indexOf("meh"));
ok("each result has score", ranked.every((r) => typeof r.score === "number"));

// ---------- geo.haversine ----------
group("geo.haversine");
ok("zero distance", haversine(MOSCOW, MOSCOW) === 0);
ok("~1113m for +0.01 lat", (() => {
  const d = haversine(MOSCOW, { lat: MOSCOW.lat + 0.01, lng: MOSCOW.lng });
  return Math.abs(d - 1113) < 30;
})(), String(Math.round(haversine(MOSCOW, { lat: MOSCOW.lat + 0.01, lng: MOSCOW.lng }))));
ok("symmetric", (() => {
  const p = { lat: 55.76, lng: 37.62 };
  return approx(haversine(MOSCOW, p), haversine(p, MOSCOW), 1e-6);
})());

// ---------- geo.planarLaplace (privacy) ----------
group("geo.planarLaplace");
const N = 3000;
let finite = true;
const radii = [];
for (let i = 0; i < N; i++) {
  const p = planarLaplace(MOSCOW.lat, MOSCOW.lng, 0.005);
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) finite = false;
  radii.push(haversine(MOSCOW, p));
}
radii.sort((a, b) => a - b);
const median = radii[Math.floor(N / 2)];
const mean = radii.reduce((s, x) => s + x, 0) / N;
ok("always finite coords", finite);
ok("never exact original (fuzzed)", radii[0] > 0);
ok("median radius in plausible 30m..6km", median > 30 && median < 6000, `median=${Math.round(median)}m`);
ok("mean radius in plausible 50m..8km", mean > 50 && mean < 8000, `mean=${Math.round(mean)}m`);
ok("smaller epsilon => more noise", (() => {
  const sample = (eps) => {
    let s = 0;
    for (let i = 0; i < 1500; i++) s += haversine(MOSCOW, planarLaplace(MOSCOW.lat, MOSCOW.lng, eps));
    return s / 1500;
  };
  return sample(0.002) > sample(0.02);
})());

// ---------- geo.zoneRadius ----------
group("geo.zoneRadius");
ok("clamped <=700", zoneRadius(0.0001) === 700);
ok("clamped >=300", zoneRadius(1) === 300);
ok("default in [300,700]", (() => { const z = zoneRadius(0.005); return z >= 300 && z <= 700; })());

// ---------- geo.latLngToCell ----------
group("geo.latLngToCell");
ok("stable for same point", latLngToCell(55.7558, 37.6173) === latLngToCell(55.7558, 37.6173));
ok("tiny jitter same cell", latLngToCell(55.7558, 37.6173) === latLngToCell(55.7560, 37.6175));
ok("far point different cell", latLngToCell(55.7558, 37.6173) !== latLngToCell(55.80, 37.70));
ok("format g8_r_c", /^g8_-?\d+_-?\d+$/.test(latLngToCell(55.7558, 37.6173)));

// ---------- geo.formatZone ----------
group("geo.formatZone");
ok("<950m shows meters", /м$/.test(formatZone(420)));
ok(">=950m shows km", /км$/.test(formatZone(1500)));
ok("rounds to >=100m floor", /100/.test(formatZone(40)));
ok("1500m => 1.5 км", formatZone(1500).includes("1.5"));

// ---------- geo constants ----------
group("geo constants");
ok("MIN_K is positive int", Number.isInteger(MIN_K) && MIN_K >= 1, String(MIN_K));

// ---------- moderation.quickRuleCheck ----------
group("moderation.quickRuleCheck");
ok("clean text approved", quickRuleCheck("Привет, пойдём за кофе?").allowed === true);
ok("profanity rejected", quickRuleCheck("ты дебил").allowed === false);
ok("threat rejected", quickRuleCheck("я тебя убью").allowed === false);
ok("illegal-offer rejected", quickRuleCheck("продам вещества").allowed === false);
ok("rejected carries reason", typeof quickRuleCheck("ты урод").reason === "string");
ok("emoji-only approved", quickRuleCheck("☕🔥").allowed === true);

// ---------- summary ----------
console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
process.exit(fail === 0 ? 0 : 1);
