import { useState } from "react";
import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { Btn, Header } from "../ui";
import { Check, Crown, Eye, Zap, Filter, Rocket } from "lucide-react";

const PERKS = [
  { icon: Eye, t: "Кому я понравился(ась)", d: "Сразу видишь взаимный интерес" },
  {
    icon: Filter,
    t: "Расширенные фильтры",
    d: "Возраст, интересы, радиус до 10 км",
  },
  { icon: Zap, t: "Больше симпатий", d: "Отправляй симпатии без дневного лимита" },
  { icon: Rocket, t: "Буст видимости", d: "Тебя чаще показывают рядом" },
];

const PLANS = [
  { id: "month", title: "1 месяц", price: "399 ₽", sub: "в месяц" },
  {
    id: "year",
    title: "12 месяцев",
    price: "199 ₽",
    sub: "в месяц",
    badge: "−50%",
  },
];

export default function Paywall() {
  const { go, setMe, me } = useApp();
  const [plan, setPlan] = useState("year");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  // Реальный платёжный поток: сервер создаёт инвойс (/api/payments), затем оплата
  // агрегатора. SEAM: в проде здесь Telegram.WebApp.openInvoice / Stripe-редирект.
  // Демо подтверждает платёж сразу, чтобы прокликать весь флоу + начисление премиума.
  const buy = async () => {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      const r = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_invoice", plan }),
      });
      const data = await r.json();
      // Реальная оплата: открываем нативный инвойс Telegram Stars.
      const tg =
        typeof window !== "undefined" &&
        window.Telegram &&
        window.Telegram.WebApp;
      if (data?.invoiceLink && tg?.openInvoice) {
        tg.openInvoice(data.invoiceLink, (status) => {
          // Начисление премиума делает вебхук /api/payments (action:confirm)
          // с проверкой подписи. Здесь — только UX-переход по факту оплаты.
          if (status === "paid") {
            setMe({ isPremium: true });
            go("main");
          } else {
            setBusy(false);
          }
        });
        return;
      }
      // Фолбэк демо-подтверждения — только когда сервер явно разрешил локальный демо-режим.
      if (data?.paymentId && data?.demoAllowed) {
        const confirm = await fetch("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "confirm",
            plan,
            paymentId: data.paymentId,
            providerPaymentId: "demo:" + data.paymentId,
          }),
        });
        const confirmData = await confirm.json();
        if (!confirm.ok || !confirmData?.ok) {
          throw new Error(confirmData?.error || "Платёж не подтвердился");
        }
        setMe({ isPremium: true });
        go("main");
        return;
      }
      setNote("Реальный инвойс сейчас недоступен, а демо-платёж отключён. Подключи Telegram Stars или включи локальный демо-режим.");
      setBusy(false);
    } catch (e) {
      console.error(e);
      setNote("Не удалось оформить оплату. Проверь подключение платежей и попробуй ещё раз.");
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Рядом+" onBack={() => go("main")} />
      <div className="flex-1 overflow-y-auto px-6">
        <div className="flex flex-col items-center text-center pt-2 pb-6">
          <div
            className="w-16 h-16 rounded-[22px] flex items-center justify-center mb-3"
            style={{
              background: `linear-gradient(135deg, ${C.warm}, ${C.warning})`,
              boxShadow: "0 8px 30px rgba(255,106,61,.4)",
            }}
          >
            <Crown size={32} color="#0A0C12" />
          </div>
          <h1
            className="font-manrope font-bold text-[26px]"
            style={{ color: C.text }}
          >
            Больше встреч рядом
          </h1>
          <p
            className="font-manrope text-[14px] mt-1"
            style={{ color: C.text2 }}
          >
            Открой все возможности «Рядом»
          </p>
        </div>

        <div className="flex flex-col gap-2.5 mb-6">
          {PERKS.map((p) => (
            <div
              key={p.t}
              className="flex items-center gap-3 p-3 rounded-[16px]"
              style={{
                backgroundColor: C.card,
                border: `1px solid ${C.hairline}`,
              }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center"
                style={{ backgroundColor: "rgba(255,106,61,.14)" }}
              >
                <p.icon size={20} color={C.warm} />
              </div>
              <div className="flex-1">
                <p
                  className="font-manrope font-semibold text-[14px]"
                  style={{ color: C.text }}
                >
                  {p.t}
                </p>
                <p
                  className="font-manrope text-[12px]"
                  style={{ color: C.text2 }}
                >
                  {p.d}
                </p>
              </div>
              <Check size={18} color={C.cool} />
            </div>
          ))}
        </div>

        <div className="flex gap-3 mb-2">
          {PLANS.map((pl) => {
            const active = plan === pl.id;
            return (
              <button
                key={pl.id}
                onClick={() => setPlan(pl.id)}
                className="flex-1 p-4 rounded-[18px] relative text-left"
                style={{
                  backgroundColor: C.surface,
                  border: `2px solid ${active ? C.warm : C.hairline}`,
                }}
              >
                {pl.badge && (
                  <span
                    className="absolute -top-2 right-3 px-2 py-0.5 rounded-full font-manrope text-[10px] font-bold"
                    style={{ backgroundColor: C.warm, color: "#0A0C12" }}
                  >
                    {pl.badge}
                  </span>
                )}
                <p
                  className="font-manrope text-[13px] font-semibold"
                  style={{ color: C.text2 }}
                >
                  {pl.title}
                </p>
                <p
                  className="font-manrope font-bold text-[22px] mt-1"
                  style={{ color: C.text, fontVariantNumeric: "tabular-nums" }}
                >
                  {pl.price}
                </p>
                <p
                  className="font-manrope text-[12px]"
                  style={{ color: C.muted }}
                >
                  {pl.sub}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5">
        <Btn full variant="primary" onClick={buy}>
          {me.isPremium ? "Подписка активна" : "Оформить Рядом+"}
        </Btn>
        {note && (
          <p
            className="font-manrope text-[12px] text-center mt-3"
            style={{ color: C.warning }}
          >
            {note}
          </p>
        )}
        <p
          className="font-manrope text-[11px] text-center mt-3"
          style={{ color: C.muted }}
        >
          Демо-режим: платёж подтверждается без списания. Подключение агрегатора
          (Telegram Stars / Stripe) — в /api/payments. Отмена в любой момент.
        </p>
      </div>
    </div>
  );
}
