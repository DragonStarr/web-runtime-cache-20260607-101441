// Партнёрская/реферальная программа (бэкенд). Логика/антифрод — в lib/referral.js, юридика — в lib/legal.js.
//  GET  /api/referral            -> мой код + статистика + майлстоны + вкладка партнёра (рефералы + заработок)
//  POST { action: "attribute" | "activate" | "history" | "set_self_employed" | "accept_terms" }
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import {
  generateReferralCode,
  parseStartParam,
  validateReferral,
  isActivated,
  referralStats,
  REFERRAL_TIERS,
  REWARD_INVITEE,
} from "@/lib/referral";
import { starsToRub } from "@/lib/payouts";
import { splitEarningsByTier } from "@/lib/commission";
import {
  LEGAL_VERSIONS,
  requiredConsentKeys,
  hasAllRequiredConsents,
  canReceivePayout,
} from "@/lib/legal";

// Сводка по каждому рефералу: сколько я заработал на нём (из commissions, где payer_id = реферал).
async function loadReferrals(me) {
  let links = [];
  try {
    links = await sql`
      SELECT r.invitee_id, r.activated, p.name
      FROM referrals r
      LEFT JOIN profiles p ON p.id = r.invitee_id
      WHERE r.referrer_id = ${me}
      ORDER BY r.created_at DESC`;
  } catch {}
  if (!links.length) return [];

  let earn = [];
  try {
    earn = await sql`
      SELECT payer_id, count(*)::int AS n, coalesce(sum(amount_stars), 0) AS stars
      FROM commissions
      WHERE beneficiary_id = ${me}
      GROUP BY payer_id`;
  } catch {}
  const byPayer = new Map(earn.map((e) => [e.payer_id, e]));

  return links.map((l) => {
    const e = byPayer.get(l.invitee_id);
    const stars = e ? Number(e.stars) : 0;
    return {
      inviteeId: l.invitee_id,
      name: l.name || "Гость",
      activated: !!l.activated,
      accruals: e ? e.n : 0,
      earnedStars: stars,
      earnedRub: starsToRub(stars),
    };
  });
}

export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  const code = generateReferralCode(me);
  try {
    await sql`UPDATE profiles SET ref_code = ${code} WHERE id = ${me} AND (ref_code IS NULL OR ref_code <> ${code})`;
  } catch {}

  let rows = [];
  try {
    rows =
      await sql`SELECT invitee_id, activated FROM referrals WHERE referrer_id = ${me}`;
  } catch {}
  const stats = referralStats(rows.map((r) => ({ activated: r.activated })));

  let selfEmployed = null;
  let partnerAgreementAt = null;
  try {
    const prof =
      await sql`SELECT partner_self_employed, partner_agreement_at FROM profiles WHERE id = ${me} LIMIT 1`;
    if (prof[0]) {
      selfEmployed = prof[0].partner_self_employed;
      partnerAgreementAt = prof[0].partner_agreement_at;
    }
  } catch {}

  const referrals = await loadReferrals(me);
  // 2-уровневый заработок: комиссии tier-1 (прямые) + tier-2 (рефералы рефералов).
  // Раньше считались только прямые — L2-доход был невидим.
  let tierGroups = [];
  try {
    tierGroups = await sql`
      SELECT tier, count(*)::int AS n, coalesce(sum(amount_stars), 0) AS stars
      FROM commissions
      WHERE beneficiary_id = ${me}
      GROUP BY tier`;
  } catch {}
  const earn = splitEarningsByTier(
    tierGroups.map((g) => ({ tier: g.tier, n: g.n, stars: Number(g.stars) })),
  );
  const totalRub = starsToRub(earn.totalStars);
  const l2Earnings = {
    accruals: earn.l2Count,
    stars: earn.l2Stars,
    rub: starsToRub(earn.l2Stars),
  };
  const payoutGate = canReceivePayout({
    selfEmployed:
      selfEmployed === true ? "yes" : selfEmployed === false ? "no" : "unknown",
    consents: {
      partner_terms: !!partnerAgreementAt,
      partner_selfemployed: !!partnerAgreementAt,
      partner_tax: !!partnerAgreementAt,
    },
  });

  return Response.json({
    code,
    stats,
    tiers: REFERRAL_TIERS,
    referrals,
    totalEarnedRub: totalRub,
    l2Earnings,
    selfEmployed,
    partnerAgreementAt,
    canPayout: payoutGate.ok,
    payoutReason: payoutGate.reason,
    legalVersions: LEGAL_VERSIONS,
  });
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const action = body && body.action;

  // 1) Привязка пригласившего (вызывает ПРИГЛАШЁННЫЙ при первом входе).
  if (action === "attribute") {
    const code =
      parseStartParam(body.startParam) || String(body.code || "").toUpperCase();
    if (!code) return Response.json({ error: "Нет кода" }, { status: 400 });

    const existing =
      await sql`SELECT 1 FROM referrals WHERE invitee_id = ${me} LIMIT 1`;
    if (existing.length) return Response.json({ ok: true, already: true });

    const ref =
      await sql`SELECT id FROM profiles WHERE ref_code = ${code} LIMIT 1`;
    const referrerId = ref[0] && ref[0].id;
    if (!referrerId)
      return Response.json({ error: "Код не найден" }, { status: 404 });

    const recent = await sql`
      SELECT extract(epoch from created_at) * 1000 AS ts
      FROM referrals
      WHERE referrer_id = ${referrerId} AND created_at > now() - interval '1 day'`;
    const v = validateReferral({
      referrerId,
      inviteeId: me,
      recentTimestamps: recent.map((r) => Number(r.ts)),
    });
    if (!v.ok)
      return Response.json(
        { error: "Отклонено", reason: v.reason },
        { status: 409 },
      );

    await sql`INSERT INTO referrals (referrer_id, invitee_id, code)
      VALUES (${referrerId}, ${me}, ${code})
      ON CONFLICT (invitee_id) DO NOTHING`;
    await sql`UPDATE profiles SET referred_by = ${referrerId} WHERE id = ${me}`;
    return Response.json({ ok: true });
  }

  // 2) Активация: награда только после заполнения профиля (анти-фейк).
  if (action === "activate") {
    const prof =
      await sql`SELECT name, age, interests FROM profiles WHERE id = ${me} LIMIT 1`;
    const p = prof[0];
    if (
      !p ||
      !isActivated({ name: p.name, age: p.age, interests: p.interests })
    ) {
      return Response.json({ ok: false, reason: "not_activated" });
    }
    const link =
      await sql`SELECT referrer_id, activated FROM referrals WHERE invitee_id = ${me} LIMIT 1`;
    if (!link.length || link[0].activated)
      return Response.json({ ok: true, granted: false });

    const referrerId = link[0].referrer_id;
    await sql`UPDATE referrals SET activated = true, activated_at = now() WHERE invitee_id = ${me}`;
    await sql`UPDATE profiles SET earned_rewinds = earned_rewinds + ${REWARD_INVITEE.rewinds || 0} WHERE id = ${me}`;
    await sql`UPDATE profiles SET earned_rewinds = earned_rewinds + 1 WHERE id = ${referrerId}`;
    return Response.json({ ok: true, granted: true });
  }

  // 3) История начислений по конкретному рефералу (при нажатии на карточку).
  if (action === "history") {
    const inviteeId = String(body.inviteeId || "");
    if (!inviteeId)
      return Response.json({ error: "Нет реферала" }, { status: 400 });
    // Авторизация: реферал должен быть привязан именно к этому партнёру.
    const own =
      await sql`SELECT 1 FROM referrals WHERE referrer_id = ${me} AND invitee_id = ${inviteeId} LIMIT 1`;
    if (!own.length)
      return Response.json({ error: "Нет доступа" }, { status: 403 });

    let acc = [];
    try {
      acc = await sql`
        SELECT tier, rate, amount_stars, paid, created_at
        FROM commissions
        WHERE beneficiary_id = ${me} AND payer_id = ${inviteeId}
        ORDER BY created_at DESC
        LIMIT 100`;
    } catch {}
    const history = acc.map((a) => ({
      tier: a.tier,
      rate: a.rate,
      stars: Number(a.amount_stars),
      rub: starsToRub(Number(a.amount_stars)),
      paid: !!a.paid,
      at: a.created_at,
    }));
    return Response.json({ ok: true, inviteeId, history });
  }

  // 4) Статус самозанятости (обязательное условие выплат).
  if (action === "set_self_employed") {
    const value = body.value === true;
    await sql`UPDATE profiles SET partner_self_employed = ${value} WHERE id = ${me}`;
    return Response.json({ ok: true, selfEmployed: value });
  }

  // 5) Принятие соглашений (галочки). scope: signup | partner.
  if (action === "accept_terms") {
    const scope = body.scope === "partner" ? "partner" : "signup";
    const docs = Array.isArray(body.docs) ? body.docs : [];
    const acceptedKeys = docs.map((d) => d && d.key).filter(Boolean);
    if (!hasAllRequiredConsents(scope, acceptedKeys)) {
      return Response.json(
        {
          ok: false,
          reason: "missing_required",
          required: requiredConsentKeys(scope),
        },
        { status: 400 },
      );
    }
    for (const d of docs) {
      const key = String(d.key);
      const version = String(d.version || LEGAL_VERSIONS[key] || "");
      await sql`INSERT INTO consents (user_id, doc_key, version, scope)
        VALUES (${me}, ${key}, ${version}, ${scope})
        ON CONFLICT (user_id, doc_key, version) DO NOTHING`;
    }
    if (scope === "signup") {
      await sql`UPDATE profiles SET tos_accepted_at = now(), privacy_accepted_at = now() WHERE id = ${me}`;
    } else {
      await sql`UPDATE profiles SET partner_agreement_at = now() WHERE id = ${me}`;
    }
    return Response.json({ ok: true, scope });
  }

  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}
