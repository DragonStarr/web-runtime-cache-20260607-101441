import { useState, useMemo } from "react";
import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { Btn } from "../ui";
import { MapPin, Zap, ShieldCheck, Users } from "lucide-react";
import { LOGO_BURST_EMOJI, pickReward } from "../../lib/emoji";

// Бренд-первый онбординг (как у всех): лого + внятный value-prop, а не экран про секьюрити.
// Эмодзи «в тему» рядом с каждым пунктом. Пасхалка: тап по лого → вылет эмодзи → награда.
// РЕФЕРЕНС эффекта: canvas-confetti (shapeFromText) — реализация без зависимости
// (чистый DOM/CSS), чтобы не раздувать бандл и работало офлайн.
// РЕФЕРЕНС онбординга: Easterok/telegram-onboarding-kit (MIT).

const FEATURES = [
  {
    icon: MapPin,
    color: C.cool,
    emoji: "📍",
    title: "Кто рядом — по темам",
    text: "Спорт, кофе, музыка, мото. Видишь, кто поблизости и чем живёт сейчас.",
  },
  {
    icon: Zap,
    color: C.warm,
    emoji: "⚡",
    title: "Активный поиск",
    text: "Как в такси: зови на кофе, прогулку или в бар — и кто рядом откликнется.",
  },
  {
    icon: Users,
    color: C.like,
    emoji: "🎉",
    title: "Живые люди, без негатива",
    text: "Только позитивные отзывы после встречи и тёплая лента «что на душе».",
  },
  {
    icon: ShieldCheck,
    color: C.cool,
    emoji: "🔒",
    title: "Приватность зоной",
    text: "Показываем зону ~300–700 м, а не точку. Точные координаты не храним.",
  },
];

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function Onboarding() {
  const go = useApp((s) => s.go);
  const [bursts, setBursts] = useState([]);
  const [reward, setReward] = useState(null);
  const [taps, setTaps] = useState(0);
  const reduce = useMemo(prefersReducedMotion, []);

  const onLogoTap = () => {
    setTaps((t) => t + 1);
    const r = pickReward();
    setReward(r);
    window.setTimeout(() => setReward(null), 2600);
    if (reduce) return; // уважаем reduced-motion: награда есть, полёта нет
    const batch = Array.from({ length: 9 }).map((_, k) => ({
      id: `${Date.now()}_${k}`,
      emoji: LOGO_BURST_EMOJI[Math.floor(Math.random() * LOGO_BURST_EMOJI.length)],
      dx: Math.round((Math.random() - 0.5) * 180),
      delay: Math.round(Math.random() * 90),
    }));
    setBursts((b) => [...b, ...batch]);
    window.setTimeout(() => {
      setBursts((b) => b.slice(batch.length));
    }, 1200);
  };

  const keyframes =
    "@keyframes ryadom-float{0%{transform:translate(-50%,0) scale(.6);opacity:0}" +
    "15%{opacity:1}100%{transform:translate(calc(-50% + var(--dx)),-150px) scale(1.1);opacity:0}}" +
    "@keyframes ryadom-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}" +
    "@media (prefers-reduced-motion: reduce){.ryadom-orb{animation:none !important}}";

  const cardStyle = {
    backgroundColor: C.card,
  };
  const titleStyle = {
    color: C.text,
  };
  const subStyle = {
    color: C.text2,
  };
  const mutedStyle = {
    color: C.muted,
  };
  const toastStyle = {
    backgroundColor: C.text,
    color: C.bg,
    boxShadow: "0 12px 40px rgba(0,0,0,.25)",
  };

  return (
    <div className="flex-1 flex flex-col px-6 pt-12 pb-9">
      <style>{keyframes}</style>

      {/* Лого + вордмарк (хиро) */}
      <div className="flex flex-col items-center text-center pt-4">
        <div className="relative">
          <button
            type="button"
            onClick={onLogoTap}
            aria-label="Логотип Рядом"
            className="ryadom-orb relative w-28 h-28 rounded-[34px] flex items-center justify-center active:scale-95 transition-transform"
            style={{
              background: `radial-gradient(120% 120% at 30% 25%, ${C.warm} 0%, ${C.like} 55%, ${C.cool} 120%)`,
              boxShadow: `0 18px 60px color-mix(in srgb, ${C.warm} 35%, transparent)`,
              animation: reduce ? "none" : "ryadom-pulse 3.2s ease-in-out infinite",
            }}
          >
            <MapPin size={56} color="#fff" strokeWidth={2.4} />
          </button>

          {bursts.map((b) => (
            <span
              key={b.id}
              className="absolute left-1/2 top-1/2 text-2xl pointer-events-none select-none"
              style={{
                "--dx": `${b.dx}px`,
                animation: `ryadom-float 1.1s ${b.delay}ms ease-out forwards`,
              }}
            >
              {b.emoji}
            </span>
          ))}
        </div>

        <h1
          className="font-manrope font-extrabold text-[40px] leading-none mt-6"
          style={titleStyle}
        >
          Рядом
        </h1>
        <p className="font-manrope text-[16px] mt-2" style={subStyle}>
          Живые люди по соседству — прямо сейчас.
        </p>
        {taps > 0 && (
          <p className="font-manrope text-[12px] mt-1" style={mutedStyle}>
            👆 ты нашёл пасхалку · тапов: {taps}
          </p>
        )}
      </div>

      {/* Value-prop список с контекстными эмодзи */}
      <div className="flex-1 flex flex-col justify-center gap-3 mt-8">
        {FEATURES.map((f) => {
          const Icon = f.icon;
          return (
            <div
              key={f.title}
              className="flex items-start gap-3 rounded-2xl p-3.5"
              style={cardStyle}
            >
              <div
                className="shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center"
                style={{
                  backgroundColor: `color-mix(in srgb, ${f.color} 16%, transparent)`,
                }}
              >
                <Icon size={22} color={f.color} strokeWidth={2.2} />
              </div>
              <div className="flex-1">
                <div
                  className="font-manrope font-bold text-[16px] flex items-center gap-1.5"
                  style={titleStyle}
                >
                  <span>{f.title}</span>
                  <span aria-hidden="true">{f.emoji}</span>
                </div>
                <div
                  className="font-manrope text-[13.5px] mt-0.5 leading-snug"
                  style={subStyle}
                >
                  {f.text}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6">
        <Btn onClick={() => go("location")}>Поехали</Btn>
        <p className="font-manrope text-[12px] text-center mt-3" style={mutedStyle}>
          Дальше настроим геолокацию и профиль.
        </p>
      </div>

      {/* Тост награды от пасхалки */}
      {reward && (
        <div
          className="fixed left-1/2 bottom-24 -translate-x-1/2 px-4 py-2.5 rounded-2xl font-manrope text-[14px] font-semibold z-50"
          style={toastStyle}
        >
          🎁 {reward.label}
        </div>
      )}
    </div>
  );
}
