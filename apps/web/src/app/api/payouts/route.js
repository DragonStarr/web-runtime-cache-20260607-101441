// Выплаты партнёрам через ЮKassa Payouts API (/v3/payouts).
// Поток: накопленная комиссия (commissions, paid=false) -> POST /v3/payouts ->
//   реестр payouts(pending) -> вебхук payout.succeeded -> commissions.paid=true.
// SEAM АГРЕГАТОРА: реальный HTTP-вызов включается при наличии секретов
//   YOOKASSA_SHOP_ID + YOOKASSA_SECRET_KEY (+ отдельный договор на выплаты и пополняемый баланс).
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import {
  starsToRub,
  canPayout,
  validateDestination,
  buildPayoutRequest,
  payoutIdempotenceKey,
  parsePayoutWebhook,
  MIN_PAYOUT_RUB,
} from "@/lib/payouts";

const YK_ENABLED = !!(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY);

// Реальный вызов ЮKassa либо демо-объект (если агрегатор ещё не подключён).
async function callYooKassaPayout(body, idempotenceKey) {
  if (!YK_ENABLED) {
    return { id: "demo:" + idempotenceKey, status: "succeeded", demo: true, amount: body.amount };
  }
  const auth = Buffer.from(
    process.env.YOOKASSA_SHOP_ID + ":" + process.env.YOOKASSA_SECRET_KEY,
  ).toString("base64");
  const res = await fetch("https://api.yookassa.ru/v3/payouts", {
    method: "POST",
    headers: {
      Authorization: "Basic " + auth,
      "Idempotence-Key": idempotenceKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json && json.description ? json.description : "yookassa_payout_failed");
  return json;
}

async function unpaidBalance(me) {
  const r = await sql`SELECT COALESCE(SUM(amount_stars),0)::float AS stars, COUNT(*)::int AS n
    FROM commissions WHERE beneficiary_id = ${me} AND paid = false AND payout_id IS NULL`;
  const stars = (r[0] && r[0].stars) || 0;
  return { stars, count: (r[0] && r[0].n) || 0, rub: starsToRub(stars) };
}

export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  const bal = await unpaidBalance(me);
  const m = await sql`SELECT type FROM payout_methods WHERE user_id = ${me} LIMIT 1`;
  const hist = await sql`SELECT id, amount_rub, status, created_at, paid_at FROM payouts
    WHERE beneficiary_id = ${me} ORDER BY created_at DESC LIMIT 20`;
  return Response.json({
    ok: true,
    balance: bal,
    minPayoutRub: MIN_PAYOUT_RUB,
    hasMethod: m.length > 0,
    method: (m[0] && m[0].type) || null,
    aggregatorConnected: YK_ENABLED,
    payouts: hist,
  });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const action = body && body.action;

  // Вебхук ЮKassa приходит без нашей сессии — в проде ВЕРИФИЦИРОВАТЬ подпись/IP.
  if (action === "webhook") {
    const ev = parsePayoutWebhook(body.event || body);
    if (!ev.payoutId) return Response.json({ error: "Нет id выплаты" }, { status: 400 });
    if (ev.paid) {
      await sql`UPDATE payouts SET status = 'succeeded', paid_at = now() WHERE id = ${ev.payoutId}`;
      await sql`UPDATE commissions SET paid = true WHERE payout_id = ${ev.payoutId}`;
    } else if (ev.canceled) {
      await sql`UPDATE payouts SET status = 'canceled' WHERE id = ${ev.payoutId}`;
      // Возврат комиссий в пул — снова доступны к выплате.
      await sql`UPDATE commissions SET payout_id = NULL WHERE payout_id = ${ev.payoutId} AND paid = false`;
    }
    return Response.json({ ok: true, status: ev.status });
  }

  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  if (action === "set_method") {
    const dest = body.destination || {};
    const dv = validateDestination(dest);
    if (!dv.ok) return Response.json({ error: "Некорректные реквизиты: " + dv.reason }, { status: 400 });
    await sql`INSERT INTO payout_methods (user_id, type, phone, bank_id, card_synonym, account_number)
      VALUES (${me}, ${dest.type}, ${dest.phone || null}, ${dest.bankId || null}, ${dest.cardSynonym || null}, ${dest.accountNumber || null})
      ON CONFLICT (user_id) DO UPDATE SET type = ${dest.type}, phone = ${dest.phone || null},
        bank_id = ${dest.bankId || null}, card_synonym = ${dest.cardSynonym || null}, account_number = ${dest.accountNumber || null}`;
    return Response.json({ ok: true });
  }

  if (action === "request") {
    const bal = await unpaidBalance(me);
    const guard = canPayout({ amountRub: bal.rub });
    if (!guard.ok) return Response.json({ error: "Выплата недоступна", reason: guard.reason, balance: bal }, { status: 400 });

    const m = await sql`SELECT * FROM payout_methods WHERE user_id = ${me} LIMIT 1`;
    if (!m.length) return Response.json({ error: "Не заданы реквизиты выплаты" }, { status: 400 });
    const row = m[0];
    const destination =
      row.type === "sbp"
        ? { type: "sbp", phone: row.phone, bankId: row.bank_id }
        : row.type === "bank_card"
          ? { type: "bank_card", cardSynonym: row.card_synonym }
          : { type: "yoo_money", accountNumber: row.account_number };

    const batchId = Date.now();
    const idemp = payoutIdempotenceKey(me, batchId);
    const built = buildPayoutRequest({
      amountRub: bal.rub,
      destination,
      description: "Партнёрская выплата Рядом+",
      metadata: { beneficiary_id: me, batch_id: String(batchId), stars: bal.stars },
    });
    if (!built.ok) return Response.json({ error: "Не удалось сформировать выплату", reason: built.reason }, { status: 400 });

    let payout;
    try {
      payout = await callYooKassaPayout(built.body, idemp);
    } catch (e) {
      return Response.json({ error: "Ошибка агрегатора: " + String((e && e.message) || e) }, { status: 502 });
    }

    const status = payout.status || "pending";
    const paidAt = status === "succeeded" ? new Date().toISOString() : null;
    await sql`INSERT INTO payouts (id, beneficiary_id, amount_rub, amount_stars, status, idempotence_key, paid_at)
      VALUES (${payout.id}, ${me}, ${bal.rub}, ${bal.stars}, ${status}, ${idemp}, ${paidAt})
      ON CONFLICT (id) DO NOTHING`;
    // Резервируем комиссии за выплатой; при succeeded — сразу помечаем оплаченными.
    await sql`UPDATE commissions SET payout_id = ${payout.id}
      WHERE beneficiary_id = ${me} AND paid = false AND payout_id IS NULL`;
    if (status === "succeeded") {
      await sql`UPDATE commissions SET paid = true WHERE payout_id = ${payout.id}`;
    }
    return Response.json({ ok: true, payoutId: payout.id, status, amountRub: bal.rub, demo: !!payout.demo });
  }

  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}
