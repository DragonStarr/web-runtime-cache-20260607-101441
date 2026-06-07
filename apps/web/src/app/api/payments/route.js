// Платёжный бэкенд (логика ГОТОВА, осталось подключить агрегатора).
// POST {action:"create_invoice", plan}  -> создаёт pending-платёж + дескриптор инвойса.
// POST {action:"confirm", plan, providerPaymentId, amountStars} -> вебхук-подтверждение:
//   начисляет премиум + комиссию партнёрки (2 уровня) на РЕАЛЬНУЮ покупку.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import {
  getPlan,
  premiumUntil,
  buildStarsInvoice,
  verifyAmount,
  isDemoPaymentsAllowed,
  validatePaymentConfirmation,
} from "@/lib/payments";
import { computeCommission } from "@/lib/commission";

function daysSince(iso) {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.floor((Date.now() - t) / 86400000);
}

// L1 — прямой реферер, L2 — реферер реферера. Только активированные, жёсткий кап 2 уровня.
async function loadUpline(me) {
  const l1 =
    await sql`SELECT referrer_id, activated, activated_at FROM referrals WHERE invitee_id = ${me} LIMIT 1`;
  if (!l1.length) return [];
  const r1 = l1[0];
  const out = [
    {
      userId: r1.referrer_id,
      activated: r1.activated,
      daysSinceActivation: daysSince(r1.activated_at),
    },
  ];
  const l2 =
    await sql`SELECT referrer_id, activated, activated_at FROM referrals WHERE invitee_id = ${r1.referrer_id} LIMIT 1`;
  if (l2.length) {
    const r2 = l2[0];
    out.push({
      userId: r2.referrer_id,
      activated: r2.activated,
      daysSinceActivation: daysSince(r2.activated_at),
    });
  }
  return out;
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
  const action = body?.action;

  if (action === "create_invoice") {
    const plan = getPlan(body.plan);
    if (!plan)
      return Response.json({ error: "Неизвестный план" }, { status: 400 });
    const inv = buildStarsInvoice(plan.id);
    const paymentId = inv.payload.payload;
    await sql`INSERT INTO payments (id, user_id, plan, amount_stars, status)
      VALUES (${paymentId}, ${me}, ${plan.id}, ${plan.stars}, 'pending')
      ON CONFLICT (id) DO NOTHING`;
    // Реальный Telegram Stars invoice link через Bot API createInvoiceLink
    // (currency XTR, пустой provider_token). Включается при заданном
    // TELEGRAM_BOT_TOKEN; без токена честно отдаём invoiceLink=null.
    let invoiceLink = null;
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (token) {
      try {
        const tgRes = await fetch(
          `https://api.telegram.org/bot${token}/createInvoiceLink`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: inv.payload.title,
              description: inv.payload.description,
              payload: inv.payload.payload,
              provider_token: "",
              currency: "XTR",
              prices: inv.payload.prices,
            }),
          },
        );
        const data = await tgRes.json();
        if (data?.ok && data.result) invoiceLink = data.result;
        else throw new Error(data?.description || "createInvoiceLink failed");
      } catch (e) {
        console.error("createInvoiceLink error", String((e && e.message) || e));
      }
    }
    return Response.json({
      ok: true,
      invoice: inv.payload,
      paymentId,
      invoiceLink,
      demoAllowed: !invoiceLink && isDemoPaymentsAllowed(process.env),
    });
  }

  if (action === "confirm") {
    // В ПРОДЕ сюда приходит вебхук от агрегатора с ПОДПИСЬЮ — проверять её!
    const plan = getPlan(body.plan);
    if (!plan)
      return Response.json({ error: "Неизвестный план" }, { status: 400 });
    const amt = verifyAmount(plan.id, body.amountStars ?? plan.stars);
    if (!amt.ok)
      return Response.json(
        { error: "Сумма не совпадает с планом" },
        { status: 400 },
      );
    const providerId = String(body.providerPaymentId || body.paymentId || "");
    if (!providerId)
      return Response.json({ error: "Нет providerPaymentId" }, { status: 400 });

    const confirm = validatePaymentConfirmation({
      providerPaymentId: providerId,
      env: process.env,
      secret: request.headers.get("x-payments-secret") || body.webhookSecret || "",
    });
    if (!confirm.ok) {
      return Response.json(
        { error: "Подтверждение платежа недоступно", reason: confirm.reason },
        { status: 403 },
      );
    }

    // Идемпотентность: повторный вебхук не начисляет дважды.
    const dup =
      await sql`SELECT 1 FROM payments WHERE provider_payment_id = ${providerId} AND status = 'paid' LIMIT 1`;
    if (dup.length) return Response.json({ ok: true, already: true });

    await sql`INSERT INTO payments (id, user_id, plan, amount_stars, status, provider_payment_id, paid_at)
      VALUES (${providerId}, ${me}, ${plan.id}, ${plan.stars}, 'paid', ${providerId}, now())
      ON CONFLICT (id) DO UPDATE SET status = 'paid', provider_payment_id = ${providerId}, paid_at = now()`;

    let until = null;
    if (plan.days > 0) {
      until = premiumUntil(plan.id);
      await sql`UPDATE profiles SET is_premium = true, premium_until = ${until} WHERE id = ${me}`;
    }

    // Комиссия партнёрки на РЕАЛЬНУЮ покупку (не за регистрацию — не пирамида).
    const upline = await loadUpline(me);
    const comm = computeCommission({
      payerId: me,
      amountStars: plan.stars,
      confirmed: true,
      upline,
    });
    for (const pay of comm.payouts) {
      await sql`INSERT INTO commissions (payer_id, beneficiary_id, tier, rate, amount_stars, source_payment_id)
        VALUES (${me}, ${pay.userId}, ${pay.tier}, ${pay.rate}, ${pay.amountStars}, ${providerId})`;
    }
    return Response.json({ ok: true, premiumUntil: until, commission: comm });
  }

  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}
