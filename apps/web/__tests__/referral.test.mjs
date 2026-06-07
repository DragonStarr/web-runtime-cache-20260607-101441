// Held-out оффлайн-тесты: реферальная программа + возврат анкеты (rewind).
// Чистая логика — без сети/БД. Запуск: node __tests__/referral.test.mjs
import assert from "node:assert";
import {
  generateReferralCode, buildStartParam, parseStartParam, buildInviteLink,
  tierForCount, nextTier, isActivated, validateReferral, referralStats,
  REWARD_INVITEE, REWARD_REFERRER_BASE,
} from "../src/lib/referral.js";
import {
  REWIND_FREE_DAILY, rewindsUsedToday, rewindBalance, canRewind, applyRewind,
} from "../src/lib/rewind.js";

let passed = 0;
function t(name, fn) { fn(); passed++; console.log("ok -", name); }

// --- код ---
t("code: детерминирован и стабилен", () => {
  assert.equal(generateReferralCode("u1"), generateReferralCode("u1"));
  assert.equal(generateReferralCode("u1").length, 6);
});
t("code: разные юзеры — разные коды", () => {
  assert.notEqual(generateReferralCode("u1"), generateReferralCode("u2"));
});
t("code: без похожих символов 0/O/1/I", () => {
  for (const id of ["a", "b", "abc", "42", "леша"]) {
    assert.ok(!/[01OI]/.test(generateReferralCode(id)), id);
  }
});

// --- start_param ---
t("startParam: round-trip", () => {
  const code = generateReferralCode("x");
  assert.equal(parseStartParam(buildStartParam(code)), code);
});
t("startParam: мусор -> null", () => {
  assert.equal(parseStartParam("hello"), null);
  assert.equal(parseStartParam(null), null);
  assert.equal(parseStartParam("ref_"), null);
});
t("inviteLink: содержит startapp и чистит @", () => {
  const l = buildInviteLink("@RyadomBot", "AB12CD");
  assert.ok(l.includes("t.me/RyadomBot/app?startapp=ref_AB12CD"), l);
});

// --- майлстоны ---
t("tier: 0 друзей — нет тира", () => assert.equal(tierForCount(0), null));
t("tier: 4 друга -> тир 3", () => assert.equal(tierForCount(4).count, 3));
t("tier: 100 -> последний тир 10", () => assert.equal(tierForCount(100).count, 10));
t("nextTier: после 0 -> 1", () => assert.equal(nextTier(0).count, 1));
t("nextTier: после 10 -> null", () => assert.equal(nextTier(10), null));

// --- активация (anti-fake gate) ---
t("activated: полный профиль 18+ -> true", () => {
  assert.equal(isActivated({ name: "Лёша", age: 22, interests: ["бар"] }), true);
});
t("activated: 17 лет -> false", () => {
  assert.equal(isActivated({ name: "Лёша", age: 17, interests: ["бар"] }), false);
});
t("activated: пустой профиль -> false (не за простой /start)", () => {
  assert.equal(isActivated({}), false);
  assert.equal(isActivated({ name: "А", age: 25, interests: [] }), false);
});

// --- антифрод ---
t("fraud: самоприглашение по id", () => {
  assert.equal(validateReferral({ referrerId: "a", inviteeId: "a" }).reason, "self_referral");
});
t("fraud: самоприглашение по telegram-id", () => {
  const r = validateReferral({
    referrerId: "a", inviteeId: "b",
    referrerInitDataId: "tg777", inviteeInitDataId: "tg777",
  });
  assert.equal(r.reason, "self_referral");
});
t("fraud: дубль приглашённого", () => {
  const r = validateReferral({ referrerId: "a", inviteeId: "b", existingInviteeIds: ["b"] });
  assert.equal(r.reason, "duplicate");
});
t("fraud: velocity в час", () => {
  const now = Date.now();
  const ts = Array.from({ length: 10 }, () => now - 1000);
  const r = validateReferral({ referrerId: "a", inviteeId: "b", recentTimestamps: ts, now });
  assert.equal(r.reason, "velocity_hour");
});
t("fraud: ок когда всё чисто", () => {
  assert.equal(validateReferral({ referrerId: "a", inviteeId: "b" }).ok, true);
});

// --- двусторонность награды ---
t("reward: обе стороны получают ценность (не деньги)", () => {
  assert.ok(REWARD_INVITEE.premiumDays > 0);
  assert.ok(REWARD_REFERRER_BASE.premiumDays > 0);
  assert.equal("cash" in REWARD_INVITEE, false);
});

// --- статистика ---
t("stats: считает активированных/pending/next", () => {
  const s = referralStats([{ activated: true }, { activated: true }, { activated: false }]);
  assert.equal(s.invited, 3);
  assert.equal(s.activated, 2);
  assert.equal(s.pending, 1);
  assert.equal(s.next.count, 3);
  assert.equal(s.toNext, 1);
});

// ===== REWIND =====
const base = (over) => ({
  lastSwipe: { userId: "u9", action: "skip" },
  rewindHistory: [], earnedRewinds: 0, ...over,
});

t("rewind: бесплатный доступен сразу", () => {
  const c = canRewind(base());
  assert.equal(c.ok, true);
  assert.equal(c.source, "free");
});
t("rewind: нечего откатывать", () => {
  assert.equal(canRewind(base({ lastSwipe: null })).reason, "nothing_to_undo");
});
t("rewind: нельзя после мэтча", () => {
  assert.equal(canRewind(base({ lastSwipe: { userId: "u9", matched: true } })).reason, "already_matched");
});
t("rewind: нельзя по заблокированному", () => {
  assert.equal(canRewind(base({ lastSwipe: { userId: "u9", blocked: true } })).reason, "blocked");
});
t("rewind: лимит исчерпан -> нужен earned", () => {
  const now = Date.now();
  const st = base({ rewindHistory: [now - 1000] }); // бесплатный уже использован сегодня
  assert.equal(canRewind(st, now).reason, "no_rewinds");
  const st2 = base({ rewindHistory: [now - 1000], earnedRewinds: 2 });
  const c = canRewind(st2, now);
  assert.equal(c.ok, true);
  assert.equal(c.source, "earned");
});
t("rewind: applyRewind тратит бесплатный и выставляет restoreUserId", () => {
  const now = Date.now();
  const r = applyRewind(base(), now);
  assert.equal(r.ok, true);
  assert.equal(r.patch.restoreUserId, "u9");
  assert.equal(r.patch.lastSwipe.undone, true);
  assert.equal(r.patch.rewindHistory.length, 1);
});
t("rewind: applyRewind тратит earned когда free кончился", () => {
  const now = Date.now();
  const r = applyRewind(base({ rewindHistory: [now - 1000], earnedRewinds: 2 }), now);
  assert.equal(r.ok, true);
  assert.equal(r.source, "earned");
  assert.equal(r.patch.earnedRewinds, 1);
});
t("rewind: нельзя дважды откатить одну карточку (undone)", () => {
  assert.equal(canRewind(base({ lastSwipe: { userId: "u9", undone: true } })).reason, "already_undone");
});
t("rewind: balance считает free+earned", () => {
  const b = rewindBalance(base({ earnedRewinds: 3 }));
  assert.equal(b.free, REWIND_FREE_DAILY);
  assert.equal(b.earned, 3);
  assert.equal(b.total, REWIND_FREE_DAILY + 3);
});
t("rewind: usedToday игнорирует вчерашние", () => {
  const now = Date.now();
  assert.equal(rewindsUsedToday([now - 2 * 86400e3, now - 1000], now), 1);
});

console.log("\nPASSED", passed);
