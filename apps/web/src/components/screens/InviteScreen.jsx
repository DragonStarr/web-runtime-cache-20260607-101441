// InviteScreen v3 — партнёрская вкладка: код+майлстоны (v2) + самозанятость-гейт,
// согласия (галочки), список рефералов с заработком и историей начислений по карточке.
// REFERENCE (июнь 2026):
//   Rivo/PartnerStack partner dashboard (referral list + per-referral earnings drilldown),
//   Apple/Bumble onboarding consent checkboxes, ФНС «Мой налог» self-employed flow.
import { useEffect, useState } from "react";
import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { api } from "../../lib/api";
import { Header } from "../ui";
import {
  buildInviteLink,
  REFERRAL_TIERS,
  referralStats,
  variableReward,
} from "../../lib/referral";
import {
  CONSENTS,
  LEGAL_VERSIONS,
  SELF_EMPLOYED_STEPS,
  SELF_EMPLOYED_FACTS,
} from "../../lib/legal";
import {
  Gift,
  Copy,
  Check,
  Send,
  Users,
  Trophy,
  Star,
  Zap,
  Wallet,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  FileText,
  Camera,
} from "lucide-react";

const BOT_USERNAME = "ryadom_app_bot";

const KF =
  "@keyframes msReach{0%{transform:scale(1)}30%{transform:scale(1.22)}65%{transform:scale(0.93)}100%{transform:scale(1)}}" +
  "@keyframes luckyIn{0%{opacity:0;transform:translateY(10px) scale(0.9)}55%{opacity:1;transform:translateY(-4px) scale(1.05)}100%{opacity:1;transform:translateY(0) scale(1)}}" +
  "@media(prefers-reduced-motion:reduce){.ms-dot{animation:none!important}.lucky-toast{animation:none!important}}";

export default function InviteScreen() {
  var appCtx = useApp();
  var go = appCtx.go;
  var refCode = appCtx.refCode;

  var codeState = useState("");
  var code = codeState[0];
  var setCode = codeState[1];
  var statsState = useState(null);
  var stats = statsState[0];
  var setStats = statsState[1];
  var tiersState = useState(REFERRAL_TIERS);
  var tiers = tiersState[0];
  var setTiers = tiersState[1];
  var copiedState = useState(false);
  var copied = copiedState[0];
  var setCopied = copiedState[1];
  var luckyState = useState(null);
  var lucky = luckyState[0];
  var setLucky = luckyState[1];
  var lbState = useState([]);
  var leaderboard = lbState[0];
  var setLeaderboard = lbState[1];

  // Партнёрская выплатная часть
  var refsState = useState([]);
  var referrals = refsState[0];
  var setReferrals = refsState[1];
  var rubState = useState(0);
  var totalRub = rubState[0];
  var setTotalRub = rubState[1];
  var l2State = useState(null);
  var l2Earnings = l2State[0];
  var setL2Earnings = l2State[1];
  var seState = useState(null);
  var selfEmployed = seState[0];
  var setSelfEmployed = seState[1];
  var agreedState = useState(false);
  var partnerAgreed = agreedState[0];
  var setPartnerAgreed = agreedState[1];
  var stepsState = useState(false);
  var showSteps = stepsState[0];
  var setShowSteps = stepsState[1];
  var histState = useState({});
  var hist = histState[0];
  var setHist = histState[1];
  var consentState = useState({});
  var consent = consentState[0];
  var setConsent = consentState[1];
  var busyState = useState(false);
  var busy = busyState[0];
  var setBusy = busyState[1];

  useEffect(
    function () {
      var alive = true;
      setCode(refCode());
      api
        .getReferral()
        .then(function (r) {
          if (!alive || !r) return;
          if (r.code) setCode(r.code);
          if (r.stats) setStats(r.stats);
          if (Array.isArray(r.tiers)) setTiers(r.tiers);
          if (Array.isArray(r.leaderboard)) setLeaderboard(r.leaderboard);
          if (Array.isArray(r.referrals)) setReferrals(r.referrals);
          if (typeof r.totalEarnedRub === "number")
            setTotalRub(r.totalEarnedRub);
          if (r.l2Earnings) setL2Earnings(r.l2Earnings);
          if (typeof r.selfEmployed === "boolean")
            setSelfEmployed(r.selfEmployed);
          if (r.partnerAgreementAt) setPartnerAgreed(true);
          if (r.stats && r.stats.activated > 0 && r.luckyPending) {
            var vr = variableReward(1);
            setLucky(vr);
            setTimeout(function () {
              setLucky(null);
            }, 5000);
          }
        })
        .catch(function () {
          if (alive) setStats(referralStats([]));
        });
      return function () {
        alive = false;
      };
    },
    [refCode],
  );

  var link = buildInviteLink(BOT_USERNAME, code);
  var shareText =
    "Залетай в \u00abРядом\u00bb \u2014 знакомства по геолокации. Дарю тебе 3 дня премиума \uD83C\uDF81";
  var tgShare =
    "https://t.me/share/url?url=" +
    encodeURIComponent(link) +
    "&text=" +
    encodeURIComponent(shareText);

  var copy = function () {
    navigator.clipboard
      .writeText(link)
      .then(function () {
        setCopied(true);
        setTimeout(function () {
          setCopied(false);
        }, 1600);
      })
      .catch(function () {
        setCopied(false);
      });
  };

  var confirmSE = function () {
    setBusy(true);
    api
      .setSelfEmployed(true)
      .then(function () {
        setSelfEmployed(true);
        setShowSteps(false);
      })
      .catch(function () {})
      .then(function () {
        setBusy(false);
      });
  };

  var partnerConsents = CONSENTS.partner || [];
  var allPartnerChecked = partnerConsents.every(function (c) {
    return !c.required || consent[c.key];
  });
  var toggleConsent = function (key) {
    var next = Object.assign({}, consent);
    next[key] = !next[key];
    setConsent(next);
  };
  var acceptPartner = function () {
    if (!allPartnerChecked) return;
    setBusy(true);
    var docs = partnerConsents.map(function (c) {
      return { key: c.key, version: c.version || LEGAL_VERSIONS.partner };
    });
    api
      .acceptTerms("partner", docs)
      .then(function (r) {
        if (r && r.ok) setPartnerAgreed(true);
      })
      .catch(function () {})
      .then(function () {
        setBusy(false);
      });
  };

  var toggleHistory = function (inviteeId) {
    var cur = hist[inviteeId];
    if (cur && cur.open) {
      var closed = Object.assign({}, hist);
      closed[inviteeId] = Object.assign({}, cur, { open: false });
      setHist(closed);
      return;
    }
    var loading = Object.assign({}, hist);
    loading[inviteeId] = { open: true, loading: true, rows: [] };
    setHist(loading);
    api
      .referralHistory(inviteeId)
      .then(function (r) {
        var done = Object.assign({}, hist);
        done[inviteeId] = {
          open: true,
          loading: false,
          rows: (r && r.history) || [],
        };
        setHist(done);
      })
      .catch(function () {
        var fail = Object.assign({}, hist);
        fail[inviteeId] = { open: true, loading: false, rows: [] };
        setHist(fail);
      });
  };

  var s = stats || {
    invited: 0,
    activated: 0,
    pending: 0,
    next: null,
    toNext: 0,
  };
  var lastTierCount = tiers.length > 0 ? tiers[tiers.length - 1].count : 10;
  var maxForBar = s.next ? s.next.count : lastTierCount;
  var pct = s.next
    ? Math.min(100, Math.round((s.activated / maxForBar) * 100))
    : 100;
  var payoutReady = selfEmployed === true && partnerAgreed;

  // — Styles —
  var cardSt = { backgroundColor: C.card, border: "1px solid " + C.hairline };
  var surfSt = {
    backgroundColor: C.surface,
    border: "1px solid " + C.hairline,
  };
  var titleSt = { color: C.text };
  var subSt = { color: C.text2 };
  var mutedSt = { color: C.muted };
  var coolSt = { color: C.cool };
  var warmSt = { color: C.warm };
  var codeSt = { color: C.warm, letterSpacing: "2px" };
  var copyBtnSt = {
    backgroundColor: C.surface,
    color: C.text,
    border: "1px solid " + C.hairline,
  };
  var shareSt = {
    backgroundColor: C.warm,
    color: "#0A0C12",
    boxShadow: "0 4px 16px rgba(255,106,61,.35)",
  };
  var heroSt = {
    backgroundColor: "color-mix(in srgb, var(--c-warm) 16%, transparent)",
    color: C.warm,
  };
  var pgBgSt = { backgroundColor: C.hairline, borderRadius: 99, height: 6 };
  var pgFillSt = {
    backgroundColor: C.cool,
    width: pct + "%",
    borderRadius: 99,
    height: 6,
    transition: "width 0.7s cubic-bezier(0.34,1.56,0.64,1)",
  };
  var luckySt = {
    backgroundColor: "color-mix(in srgb, var(--c-warm) 12%, transparent)",
    border: "1px solid " + C.hairline,
    animationName: "luckyIn",
    animationDuration: "0.45s",
    animationFillMode: "both",
  };
  var okBadgeSt = {
    backgroundColor: "color-mix(in srgb, var(--c-cool) 16%, transparent)",
    color: C.cool,
  };
  var warnBoxSt = {
    backgroundColor: "color-mix(in srgb, var(--c-warm) 10%, transparent)",
    border: "1px solid " + C.hairline,
  };
  var primaryBtn = { backgroundColor: C.cool, color: "#06231D" };
  var ghostBtn = {
    backgroundColor: C.surface,
    color: C.text,
    border: "1px solid " + C.hairline,
  };
  var disabledBtn = { backgroundColor: C.hairline, color: C.muted };
  var boxSt = {
    width: 22,
    height: 22,
    borderRadius: 6,
    border: "1.5px solid " + C.hairline,
    backgroundColor: C.card,
  };
  var boxOnSt = {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: C.cool,
    color: "#06231D",
  };
  var stepFootSt = { borderTop: "1px solid " + C.hairline };

  return (
    <div className="flex-1 overflow-y-auto">
      <style>{KF}</style>
      <Header
        title="Партнёрская"
        onBack={function () {
          go("main");
        }}
      />

      {lucky && (
        <div
          className="lucky-toast mx-5 mb-3 rounded-[16px] px-4 py-3 flex items-center gap-3"
          style={luckySt}
        >
          <Star size={20} color={C.warm} fill={C.warm} />
          <p className="font-manrope font-semibold text-[14px]" style={titleSt}>
            {lucky.lucky
              ? "\uD83C\uDF89 Счастливчик! x2 ревайнда \u2014 тебе " +
                lucky.rewinds
              : "Бонус начислен: +" + lucky.rewinds + " ревайнд"}
          </p>
        </div>
      )}

      <div className="px-5 pb-10">
        <div className="flex flex-col items-center text-center pt-2 pb-5">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3"
            style={heroSt}
          >
            <Gift size={30} />
          </div>
          <h2 className="font-manrope font-bold text-[20px]" style={titleSt}>
            Зови друзей — зарабатывайте оба
          </h2>
          <p
            className="font-manrope text-[14px] mt-1.5 leading-relaxed"
            style={subSt}
          >
            Друг получает 3 дня премиума, ты — бусты, бейджи и реальные выплаты
            с оплат приглашённых.
          </p>
        </div>

        <div className="rounded-[20px] p-4" style={cardSt}>
          <p
            className="font-manrope text-[12px] font-semibold uppercase tracking-wide"
            style={mutedSt}
          >
            Твой код
          </p>
          <p
            className="font-manrope font-extrabold text-[30px] mt-1"
            style={codeSt}
          >
            {code || "\u00B7\u00B7\u00B7\u00B7\u00B7\u00B7"}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={copy}
              className="flex-1 h-[48px] rounded-[12px] font-manrope font-semibold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition-transform"
              style={copyBtnSt}
            >
              {copied ? <Check size={17} /> : <Copy size={17} />}
              {copied ? "Скопировано" : "Скопировать"}
            </button>
            <a
              href={tgShare}
              target="_blank"
              rel="noreferrer"
              className="flex-1 h-[48px] rounded-[12px] font-manrope font-semibold text-[14px] flex items-center justify-center gap-2 active:scale-95 transition-transform"
              style={shareSt}
            >
              <Send size={17} /> В Telegram
            </a>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-3">
          {[
            { label: "Приглашено", val: s.invited },
            { label: "Активных", val: s.activated },
            { label: "Ждём", val: s.pending },
          ].map(function (item) {
            return (
              <div
                key={item.label}
                className="rounded-[16px] p-3 text-center"
                style={surfSt}
              >
                <p
                  className="font-manrope font-extrabold text-[22px]"
                  style={titleSt}
                >
                  {item.val}
                </p>
                <p className="font-manrope text-[11px] mt-0.5" style={mutedSt}>
                  {item.label}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-3 mb-1">
          <div style={pgBgSt}>
            <div style={pgFillSt} />
          </div>
          {s.next ? (
            <p
              className="font-manrope text-[12px] mt-1.5 text-center"
              style={subSt}
            >
              До &laquo;{s.next.label}&raquo;: ещё{" "}
              <b style={coolSt}>{s.toNext}</b> активных
            </p>
          ) : (
            <p
              className="font-manrope text-[12px] mt-1.5 text-center"
              style={subSt}
            >
              Все майлстоны взяты &#x1F3C6;
            </p>
          )}
        </div>

        {/* ——— ВЫПЛАТЫ: самозанятость-гейт + согласия ——— */}
        <div className="mt-5">
          <div className="flex items-center gap-2 mb-2">
            <Wallet size={16} color={C.cool} />
            <p
              className="font-manrope font-semibold text-[15px]"
              style={titleSt}
            >
              Выплаты партнёра
            </p>
          </div>

          <div className="rounded-[20px] p-4" style={cardSt}>
            <div className="flex items-center justify-between">
              <p className="font-manrope text-[13px]" style={subSt}>
                Заработано всего
              </p>
              <p
                className="font-manrope font-extrabold text-[22px]"
                style={warmSt}
              >
                {totalRub} &#8381;
              </p>
            </div>

            {/* 2-уровневая разбивка заработка (L1 прямые + L2 рефералы рефералов) */}
            {l2Earnings && l2Earnings.rub > 0 && (
              <div
                className="mt-2 flex items-center justify-between rounded-[12px] px-3 py-2 animate-[rd-fade-up_0.4s_ease]"
                style={surfSt}
              >
                <p className="font-manrope text-[12.5px]" style={subSt}>
                  &#8627; 2-й уровень ({l2Earnings.accruals} начисл.)
                </p>
                <p
                  className="font-manrope font-bold text-[13px]"
                  style={coolSt}
                >
                  +{l2Earnings.rub} &#8381;
                </p>
              </div>
            )}

            {payoutReady ? (
              <div
                className="mt-3 flex items-center gap-2 rounded-[12px] px-3 py-2"
                style={okBadgeSt}
              >
                <ShieldCheck size={16} />
                <p className="font-manrope text-[12.5px] font-semibold">
                  Статус самозанятого подтверждён — выплаты по СБП доступны
                </p>
              </div>
            ) : (
              <div className="mt-3">
                <div className="rounded-[12px] p-3" style={warnBoxSt}>
                  <p
                    className="font-manrope text-[12.5px] leading-relaxed"
                    style={subSt}
                  >
                    Чтобы получать выплаты, по закону нужен статус{" "}
                    <b style={titleSt}>самозанятого</b> (НПД). Ставка{" "}
                    {SELF_EMPLOYED_FACTS.taxIndividual}, регистрация бесплатная
                    и занимает ~10 минут.
                  </p>
                </div>

                <p
                  className="font-manrope text-[13px] font-semibold mt-3"
                  style={titleSt}
                >
                  У тебя уже есть самозанятость?
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    onClick={confirmSE}
                    disabled={busy}
                    className="flex-1 h-[44px] rounded-[12px] font-manrope font-semibold text-[13.5px] active:scale-95 transition-transform"
                    style={primaryBtn}
                  >
                    Да, я самозанятый
                  </button>
                  <button
                    onClick={function () {
                      setShowSteps(!showSteps);
                    }}
                    className="flex-1 h-[44px] rounded-[12px] font-manrope font-semibold text-[13.5px] flex items-center justify-center gap-1 active:scale-95 transition-transform"
                    style={ghostBtn}
                  >
                    Как оформить{" "}
                    {showSteps ? (
                      <ChevronDown size={15} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                  </button>
                </div>

                {showSteps && (
                  <div
                    className="mt-3 rounded-[16px] overflow-hidden"
                    style={surfSt}
                  >
                    {SELF_EMPLOYED_STEPS.map(function (st, i) {
                      var rowSt = {
                        borderTop: i === 0 ? "none" : "1px solid " + C.hairline,
                      };
                      var numSt = { backgroundColor: C.cool, color: "#06231D" };
                      var photoSt = {
                        backgroundColor: C.card,
                        border: "1px dashed " + C.hairline,
                        color: C.muted,
                      };
                      return (
                        <div key={st.n} className="px-4 py-3" style={rowSt}>
                          <div className="flex items-start gap-3">
                            <div
                              className="w-7 h-7 rounded-full flex items-center justify-center font-manrope font-bold text-[13px] shrink-0"
                              style={numSt}
                            >
                              {st.n}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p
                                className="font-manrope font-semibold text-[13.5px]"
                                style={titleSt}
                              >
                                {st.title}
                              </p>
                              <p
                                className="font-manrope text-[12.5px] mt-0.5 leading-relaxed"
                                style={subSt}
                              >
                                {st.body}
                              </p>
                              <div
                                className="mt-2 h-[92px] rounded-[10px] flex items-center justify-center gap-2"
                                style={photoSt}
                                data-photo={st.photo}
                              >
                                <Camera size={16} />{" "}
                                <span className="font-manrope text-[11px]">
                                  Скриншот шага {st.n}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div className="px-4 py-3" style={stepFootSt}>
                      <button
                        onClick={confirmSE}
                        disabled={busy}
                        className="w-full h-[44px] rounded-[12px] font-manrope font-semibold text-[13.5px] active:scale-95 transition-transform"
                        style={primaryBtn}
                      >
                        Готово — я оформил(а)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {selfEmployed === true && !partnerAgreed && (
              <div className="mt-4">
                <div className="flex items-center gap-2 mb-2">
                  <FileText size={15} color={C.warm} />
                  <p
                    className="font-manrope font-semibold text-[13.5px]"
                    style={titleSt}
                  >
                    Партнёрское соглашение
                  </p>
                </div>
                {partnerConsents.map(function (c) {
                  var on = !!consent[c.key];
                  return (
                    <button
                      key={c.key}
                      onClick={function () {
                        toggleConsent(c.key);
                      }}
                      className="w-full flex items-start gap-3 py-2 text-left"
                    >
                      <span
                        className="flex items-center justify-center shrink-0 mt-0.5"
                        style={on ? boxOnSt : boxSt}
                      >
                        {on ? <Check size={15} strokeWidth={3} /> : null}
                      </span>
                      <span
                        className="font-manrope text-[12.5px] leading-relaxed"
                        style={subSt}
                      >
                        {c.label}
                      </span>
                    </button>
                  );
                })}
                <button
                  onClick={acceptPartner}
                  disabled={!allPartnerChecked || busy}
                  className="w-full h-[46px] rounded-[12px] font-manrope font-semibold text-[14px] mt-2 active:scale-95 transition-transform"
                  style={allPartnerChecked ? primaryBtn : disabledBtn}
                >
                  Принять и активировать выплаты
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ——— МОИ РЕФЕРАЛЫ: карточки с заработком, клик → история начислений ——— */}
        {referrals.length > 0 && (
          <div className="mt-5">
            <div className="flex items-center gap-2 mb-2">
              <Users size={16} color={C.cool} />
              <p
                className="font-manrope font-semibold text-[15px]"
                style={titleSt}
              >
                Мои рефералы
              </p>
            </div>
            <div className="rounded-[20px] overflow-hidden" style={surfSt}>
              {referrals.map(function (rf, i) {
                var h = hist[rf.inviteeId];
                var open = h && h.open;
                var rowSt = {
                  borderTop: i === 0 ? "none" : "1px solid " + C.hairline,
                };
                var dotSt = rf.activated
                  ? {
                      backgroundColor:
                        "color-mix(in srgb, var(--c-cool) 18%, transparent)",
                      color: C.cool,
                    }
                  : {
                      backgroundColor: C.card,
                      color: C.muted,
                      border: "1px solid " + C.hairline,
                    };
                return (
                  <div key={rf.inviteeId} style={rowSt}>
                    <button
                      onClick={function () {
                        toggleHistory(rf.inviteeId);
                      }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-left active:opacity-80"
                    >
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center font-manrope font-bold text-[13px] shrink-0"
                        style={dotSt}
                      >
                        {(rf.name || "?").slice(0, 1).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p
                          className="font-manrope font-semibold text-[14px] truncate"
                          style={titleSt}
                        >
                          {rf.name}
                        </p>
                        <p
                          className="font-manrope text-[11.5px]"
                          style={mutedSt}
                        >
                          {rf.activated ? "Активен" : "Ждём активации"} ·{" "}
                          {rf.accruals} начисл.
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className="font-manrope font-bold text-[14px]"
                          style={warmSt}
                        >
                          {rf.earnedRub} &#8381;
                        </p>
                      </div>
                      {open ? (
                        <ChevronDown size={16} color={C.muted} />
                      ) : (
                        <ChevronRight size={16} color={C.muted} />
                      )}
                    </button>
                    {open && (
                      <div className="px-4 pb-3">
                        {h.loading ? (
                          <p
                            className="font-manrope text-[12px] py-2"
                            style={mutedSt}
                          >
                            Загружаем…
                          </p>
                        ) : h.rows.length === 0 ? (
                          <p
                            className="font-manrope text-[12px] py-2"
                            style={mutedSt}
                          >
                            Пока нет начислений. Как только реферал оплатит
                            премиум — появится здесь.
                          </p>
                        ) : (
                          <div
                            className="rounded-[12px] overflow-hidden"
                            style={cardSt}
                          >
                            {h.rows.map(function (a, j) {
                              var hrSt = {
                                borderTop:
                                  j === 0 ? "none" : "1px solid " + C.hairline,
                              };
                              var d = a.at ? new Date(a.at) : null;
                              var dateStr = d
                                ? d.getDate() + "." + (d.getMonth() + 1)
                                : "";
                              return (
                                <div
                                  key={j}
                                  className="flex items-center justify-between px-3 py-2"
                                  style={hrSt}
                                >
                                  <div className="min-w-0">
                                    <p
                                      className="font-manrope text-[12.5px]"
                                      style={subSt}
                                    >
                                      Уровень {a.tier} ·{" "}
                                      {Math.round((a.rate || 0) * 100)}%
                                    </p>
                                    <p
                                      className="font-manrope text-[11px]"
                                      style={mutedSt}
                                    >
                                      {dateStr} ·{" "}
                                      {a.paid ? "выплачено" : "накоплено"}
                                    </p>
                                  </div>
                                  <p
                                    className="font-manrope font-bold text-[13px]"
                                    style={coolSt}
                                  >
                                    {a.rub} &#8381;
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5">
          <div className="flex items-center gap-2 mb-2">
            <Trophy size={16} color={C.warm} />
            <p
              className="font-manrope font-semibold text-[15px]"
              style={titleSt}
            >
              Награды за друзей
            </p>
          </div>
          <div className="rounded-[20px] overflow-hidden" style={surfSt}>
            {tiers.map(function (t, i) {
              var reached = s.activated >= t.count;
              var rowSt = {
                borderTop: i === 0 ? "none" : "1px solid " + C.hairline,
              };
              var dotBaseSt = reached
                ? {
                    backgroundColor: C.cool,
                    color: "#06231D",
                    animationName: "msReach",
                    animationDuration: "0.55s",
                    animationFillMode: "both",
                  }
                : {
                    backgroundColor: C.card,
                    color: C.muted,
                    border: "1px solid " + C.hairline,
                  };
              return (
                <div
                  key={t.count}
                  className="flex items-center gap-3 px-4 py-3"
                  style={rowSt}
                >
                  <div
                    className="ms-dot w-8 h-8 rounded-full flex items-center justify-center font-manrope font-bold text-[13px] shrink-0"
                    style={dotBaseSt}
                  >
                    {reached ? <Check size={15} strokeWidth={3} /> : t.count}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className="font-manrope text-[13.5px]"
                      style={reached ? titleSt : subSt}
                    >
                      {t.label}
                    </p>
                    {reached && (
                      <p className="font-manrope text-[11px]" style={coolSt}>
                        Выполнено &#x2714;
                      </p>
                    )}
                  </div>
                  {t.reward && t.reward.verifiedBadge && (
                    <Zap size={14} color={C.cool} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {leaderboard.length > 0 && (
          <div className="mt-4">
            <div className="flex items-center gap-2 mb-2">
              <Star size={16} color={C.warm} />
              <p
                className="font-manrope font-semibold text-[15px]"
                style={titleSt}
              >
                Лидеры месяца
              </p>
            </div>
            <div className="rounded-[20px] overflow-hidden" style={surfSt}>
              {leaderboard.slice(0, 5).map(function (entry, i) {
                var medals = ["\uD83E\uDD47", "\uD83E\uDD48", "\uD83E\uDD49"];
                var rowSt = {
                  borderTop: i === 0 ? "none" : "1px solid " + C.hairline,
                };
                return (
                  <div
                    key={entry.userId || i}
                    className="flex items-center gap-3 px-4 py-2.5"
                    style={rowSt}
                  >
                    <span className="text-[18px] w-6 text-center shrink-0">
                      {medals[i] || String(i + 1)}
                    </span>
                    <p
                      className="flex-1 font-manrope text-[13.5px] truncate"
                      style={titleSt}
                    >
                      {entry.name || "Анон"}
                    </p>
                    <p
                      className="font-manrope font-bold text-[13px]"
                      style={coolSt}
                    >
                      {entry.activated} др.
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-[20px] p-4 mt-4" style={surfSt}>
          <div className="flex items-center gap-2 mb-1.5">
            <Users size={16} color={C.cool} />
            <p
              className="font-manrope font-semibold text-[14px]"
              style={titleSt}
            >
              Как засчитывается
            </p>
          </div>
          <p className="font-manrope text-[13px] leading-relaxed" style={subSt}>
            Награда начисляется, только когда друг активируется (имя + интерес,
            18+), а денежная выплата — с его реальных оплат. Простой переход по
            ссылке не считается — так мы отсекаем накрутку.
          </p>
        </div>
      </div>
    </div>
  );
}
