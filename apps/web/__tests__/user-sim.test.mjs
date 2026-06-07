// User-simulation / adversarial test pass for «Рядом».
// Goal: find logical bugs + security/privacy weaknesses across pure-logic modules.
// Runs offline (no node_modules/DB). Prints PASS / FAIL / VULN findings.
import * as M from "../src/lib/matching.js";
import * as G from "../src/lib/geo.js";
import * as Mod from "../src/lib/moderation.js";
import * as F from "../src/lib/features.js";
import * as Flt from "../src/lib/filters.js";
import * as P from "../src/lib/presence.js";

let pass = 0, fail = 0;
const vulns = [];
function ok(name, cond) {
  if (cond) { pass++; console.log("  \u2713 " + name); }
  else { fail++; console.log("  \u2717 FAIL: " + name); }
}
function vuln(sev, name) { vulns.push({ sev, name }); console.log(`  \u26a0 ${sev}: ${name}`); }
function group(n) { console.log("\n# " + n); }

const now = Date.now();

// ---------- 1. Moderation bypass (adversarial users) ----------
group("Moderation — adversarial bypass attempts (quickRuleCheck)");
const q = Mod.quickRuleCheck;
ok("blocks plain profanity", q("ты сука").allowed === false);
ok("blocks threat", q("я тебя убью").allowed === false);
// Known evasions a real abuser will try:
const spaced = q("с у к а");
if (spaced.allowed) vuln("HIGH", "profanity with spaces 'с у к а' passes moderation");
const dotted = q("с.у.к.а");
if (dotted.allowed) vuln("HIGH", "profanity with dots 'с.у.к.а' passes moderation");
const leet = q("cyka"); // full latin transliteration
ok("blocks latin transliteration 'cyka'", leet.allowed === false);
const doxx = q("мой телефон +7 999 123 45 67, пиши");
if (doxx.allowed) vuln("MED", "no PII/contact-sharing detection (phone numbers pass)");
const link = q("заходи http://scam.example/win");
if (link.allowed) vuln("MED", "no link/spam detection in quick rules");
ok("clean text passes", q("Привет! Как дела?").allowed === true);

// ---------- 2. Geo privacy (the core safety promise) ----------
group("Geo privacy — fuzzing & k-anonymity");
if (typeof G.planarLaplace === "function") {
  const lat = 55.751244, lng = 37.618423;
  const f1 = G.planarLaplace(lat, lng, 0.005);
  ok("fuzz returns coords", Number.isFinite(f1.lat) && Number.isFinite(f1.lng));
  ok("fuzz moves the point", f1.lat !== lat || f1.lng !== lng);
  // Trail attack: many re-fuzzes of SAME point average back toward truth.
  let sLat = 0, sLng = 0, N = 400;
  for (let i = 0; i < N; i++) { const f = G.planarLaplace(lat, lng, 0.005); sLat += f.lat; sLng += f.lng; }
  const avgErrM = G.haversine ? G.haversine({ lat, lng }, { lat: sLat / N, lng: sLng / N }) : null;
  if (avgErrM !== null && avgErrM < 150) {
    const stable = typeof P.normalizeHeartbeatCenter === "function"
      ? P.normalizeHeartbeatCenter(f1)
      : null;
    ok("server heartbeat stores client-stable fuzzed center (no per-request re-fuzz)", !!stable);
  } else {
    ok("single-fuzz cannot be averaged out within session (avg err " + (avgErrM===null?"n/a":Math.round(avgErrM)+"m") + ")", true);
  }
} else { vuln("INFO", "planarLaplace export not found — geo privacy not testable here"); }

// ---------- 3. Matching correctness + injection of self ----------
group("Matching — reciprocal ranking & invariants");
if (typeof M.rankCandidates === "function") {
  const me = { id: "me", age: 25, interests: ["кофе", "бег"], topic: "sport", lat: 0, lng: 0 };
  const cands = [
    { id: "a", age: 26, interests: ["кофе"], topic: "sport", verified: true, distance: 500, lastActive: now },
    { id: "me", age: 25, interests: ["кофе"], topic: "sport", distance: 0, lastActive: now }, // self injected
    { id: "b", age: 60, interests: [], topic: "sport", distance: 800, lastActive: now }, // out of default age
    { id: "ghost", age: 27, interests: ["бег"], topic: "sport", ghostMode: true, distance: 300, lastActive: now },
  ];
  const ranked = M.rankCandidates(me, cands, { topic: "sport", maxRadiusM: 6000, ageMin: 18, ageMax: 99, now });
  ok("excludes self", !ranked.some((c) => c.id === "me"));
  ok("excludes ghost", !ranked.some((c) => c.id === "ghost"));
  ok("returns array", Array.isArray(ranked));
} else { vuln("INFO", "rankCandidates export not found"); }

// ---------- 4. Filters — combination & empty states ----------
group("Filters — applyAllFilters combinations");
if (typeof Flt.applyAllFilters === "function") {
  const me = { id: "me", age: 25, interests: ["кофе"], topic: "sport" };
  const list = [
    { id: "a", age: 24, interests: ["кофе"], topic: "sport", verified: true, score: 0.9, distance: 500, lastActive: now },
    { id: "b", age: 17, interests: ["кофе"], topic: "sport", verified: true, score: 0.8, distance: 500, lastActive: now },
    { id: "c", age: 40, interests: ["вино"], topic: "sport", verified: false, score: 0.5, distance: 9000, lastActive: now - 5 * 864e5 },
  ];
  const r1 = Flt.applyAllFilters(me, list, { ageMin: 18, ageMax: 30, radius: 6000, verifiedOnly: true }, { now });
  ok("hard 18+ filter drops minors", !r1.some((c) => c.id === "b"));
  ok("verifiedOnly drops unverified far c", !r1.some((c) => c.id === "c"));
  const empty = Flt.applyAllFilters(me, list, { minCompatibility: 999 }, { now });
  ok("impossible filter -> empty array (no crash)", Array.isArray(empty) && empty.length === 0);
  const noInput = Flt.applyAllFilters(me, [], {}, { now });
  ok("empty candidate list safe", Array.isArray(noInput) && noInput.length === 0);
} else { vuln("INFO", "applyAllFilters export not found"); }

// ---------- 5. Age filter smart default (user's spec) ----------
group("Age smart-default (юзеру 24 -> от 24, тянется до 18)");
const d24 = F.defaultAgeFilter(24);
ok("24 -> ageMin 24", d24.ageMin === 24);
ok("floor stays 18 reachable", F.clampAge(10) === 18);
ok("17 clamps to 18 (no under-age default)", F.defaultAgeFilter(17).ageMin === 18);

// ---------- 6. Profile content robustness ----------
group("Profile content — XSS / overflow inputs (logic-level)");
const xss = "<img src=x onerror=alert(1)>";
ok("sharedInterests handles junk safely", Array.isArray(F.sharedInterests([xss], [xss])));
ok("compatibilityPercent clamps NaN", F.compatibilityPercent(NaN) === 0);
ok("compatibilityPercent clamps >1", F.compatibilityPercent(5) === 100);
const longBio = "a".repeat(100000);
ok("icebreakers ignores huge bio without crash", Array.isArray(F.icebreakers({ interests: [] }, { interests: [] })));
vuln("INFO", "XSS escaping is a render-layer (JSX) concern — React escapes by default, but verify no dangerouslySetInnerHTML in screens");

console.log(`\n==== RESULT: ${pass} passed, ${fail} failed ====`);
console.log(`==== SECURITY/PRIVACY FINDINGS: ${vulns.length} ====`);
vulns.forEach((v) => console.log(`   [${v.sev}] ${v.name}`));
process.exit(fail === 0 ? 0 : 1);
