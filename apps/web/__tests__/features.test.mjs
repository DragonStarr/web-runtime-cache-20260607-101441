// Тесты фич-движка и мультифильтра «Рядом». Запуск: node __tests__/features.test.mjs
const SRC = "../src/lib";
const {
  AGE_FLOOR,
  AGE_CEIL,
  clampAge,
  defaultAgeFilter,
  ageFilterBounds,
  sharedInterests,
  compatibilityPercent,
  isVerified,
  applyVerifiedFilter,
  matchReasons,
  icebreakers,
  GENERIC_OPENERS,
} = await import(`${SRC}/features.js`);
const { applyAllFilters } = await import(`${SRC}/filters.js`);
const { rankCandidates } = await import(`${SRC}/matching.js`);

let pass = 0,
  fail = 0;
function ok(name, cond, extra = "") {
  if (cond) {
    pass++;
    console.log("  \u2713 " + name);
  } else {
    fail++;
    console.log("  \u2717 " + name + (extra ? "  -> " + extra : ""));
  }
}
function group(t) {
  console.log("\n# " + t);
}

const now = 1_000_000_000_000;

// ---------- features.clampAge / defaultAgeFilter ----------
group("features.age");
ok("floor/ceil constants", AGE_FLOOR === 18 && AGE_CEIL === 100);
ok("clamp below floor => 18", clampAge(15) === 18);
ok("clamp above ceil => 100", clampAge(200) === 100);
ok("clamp NaN => floor", clampAge("abc") === 18);
ok("smart default: 24 => min 24", defaultAgeFilter(24).ageMin === 24);
ok("smart default: 24 => max 30 (spread 6)", defaultAgeFilter(24).ageMax === 30);
ok("smart default slider can go to 18 (floor)", ageFilterBounds().floor === 18);
ok("smart default min never below 18", defaultAgeFilter(16).ageMin === 18);
ok("smart default max capped at 100", defaultAgeFilter(99, { spread: 20 }).ageMax === 100);

// ---------- features.compatibilityPercent ----------
group("features.compatibilityPercent");
ok("0 => 0", compatibilityPercent(0) === 0);
ok("negative => 0", compatibilityPercent(-0.3) === 0);
ok("1 => 100", compatibilityPercent(1) === 100);
ok("0.5 => 50", compatibilityPercent(0.5) === 50);
ok("tiny positive => at least 1", compatibilityPercent(0.001) === 1);
ok("NaN => 0", compatibilityPercent("x") === 0);

// ---------- features.sharedInterests ----------
group("features.sharedInterests");
ok("overlap", JSON.stringify(sharedInterests(["a", "b", "c"], ["b", "c", "d"])) === JSON.stringify(["b", "c"]));
ok("empty safe", sharedInterests(undefined, undefined).length === 0);
ok("no overlap => []", sharedInterests(["a"], ["b"]).length === 0);

// ---------- features.isVerified / applyVerifiedFilter ----------
group("features.verified");
ok("verified flag true", isVerified({ verified: true }) === true);
ok("photo approved => verified", isVerified({ photoStatus: "approved" }) === true);
ok("none => not verified", isVerified({ photoStatus: "none" }) === false);
ok("null safe", isVerified(null) === false);
const vlist = [{ id: 1, verified: true }, { id: 2, photoStatus: "pending" }, { id: 3, photoStatus: "approved" }];
ok("verifiedOnly=false keeps all", applyVerifiedFilter(vlist, { verifiedOnly: false }).length === 3);
ok("verifiedOnly=true keeps verified", applyVerifiedFilter(vlist, { verifiedOnly: true }).map((x) => x.id).join(",") === "1,3");

// ---------- features.matchReasons ----------
group("features.matchReasons");
const viewer = { interests: ["Кофе", "Бег"], topic: "walk" };
const cand = { interests: ["Кофе", "Йога"], topic: "walk", lastActive: now, distance: 500, verified: true };
const reasons = matchReasons(viewer, cand, { now });
ok("mentions shared interest", reasons.some((r) => r.includes("Кофе")));
ok("mentions same vibe", reasons.some((r) => r.includes("вайб")));
ok("mentions online", reasons.some((r) => r.includes("онлайн")));
ok("mentions nearby", reasons.some((r) => r.includes("рядом")));
ok("mentions verified", reasons.some((r) => r.includes("подтверждён")));
ok("no false reasons for stranger", matchReasons({ interests: ["x"], topic: "a" }, { interests: ["y"], topic: "b", lastActive: 0, distance: 99999 }, { now }).length === 0);

// ---------- features.icebreakers ----------
group("features.icebreakers");
const ibs = icebreakers(viewer, cand, { count: 3 });
ok("returns requested count", ibs.length === 3);
ok("personalizes shared interest first", ibs[0].includes("Кофе"));
ok("fills with generic openers", ibs.some((x) => GENERIC_OPENERS.includes(x)));
ok("no-overlap still returns openers", icebreakers({ interests: [] }, { interests: [] }, { count: 2 }).length === 2);

// ---------- filters.applyAllFilters ----------
group("filters.applyAllFilters");
const me = { id: "me", interests: ["Кофе", "Бег"], lastActive: now, topic: "walk" };
const pool = [
  { id: "a", interests: ["Кофе", "Бег"], age: 25, topic: "walk", distance: 300, lastActive: now, ghostMode: false, verified: true },
  { id: "b", interests: ["Кофе"], age: 28, topic: "walk", distance: 800, lastActive: now - 100 * 3.6e6, ghostMode: false, verified: false, photoStatus: "pending" },
  { id: "c", interests: ["Шахматы"], age: 30, topic: "walk", distance: 1200, lastActive: now, ghostMode: false, photoStatus: "approved" },
  { id: "young", interests: ["Кофе"], age: 16, topic: "walk", distance: 100, lastActive: now, ghostMode: false, verified: true },
];
const base = applyAllFilters(me, pool, { topic: "walk", radius: 5000, ageMin: 18, ageMax: 99 }, { now });
ok("excludes under-18 (hard)", !base.find((x) => x.id === "young"));
ok("attaches compat percent", base.every((x) => typeof x.compat === "number"));
ok("sorted by score desc", base.every((x, i) => i === 0 || base[i - 1].score >= x.score));
const onlyVer = applyAllFilters(me, pool, { topic: "walk", radius: 5000, verifiedOnly: true }, { now });
ok("verifiedOnly keeps a & c", onlyVer.map((x) => x.id).sort().join(",") === "a,c");
const withInt = applyAllFilters(me, pool, { topic: "walk", radius: 5000, interests: ["Шахматы"] }, { now });
ok("interest filter keeps only c", withInt.length === 1 && withInt[0].id === "c");
const online = applyAllFilters(me, pool, { topic: "walk", radius: 5000, onlineRecently: true }, { now });
ok("onlineRecently drops stale b", !online.find((x) => x.id === "b"));
const tightRadius = applyAllFilters(me, pool, { topic: "walk", radius: 500 }, { now });
ok("radius filter drops far ones", tightRadius.every((x) => x.distance <= 500));
const minComp = applyAllFilters(me, pool, { topic: "walk", radius: 5000, minCompatibility: 101 }, { now });
ok("impossible minCompatibility => empty", minComp.length === 0);

// ---------- matching.rankCandidates verifiedOnly (backward compat) ----------
group("matching.rankCandidates verifiedOnly");
const rankedAll = rankCandidates(me, pool, { topic: "walk", maxRadiusM: 5000, now });
ok("default keeps unverified b", !!rankedAll.find((x) => x.id === "b"));
const rankedVer = rankCandidates(me, pool, { topic: "walk", maxRadiusM: 5000, verifiedOnly: true, now });
ok("verifiedOnly drops unverified b", !rankedVer.find((x) => x.id === "b"));

console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
process.exit(fail === 0 ? 0 : 1);
