import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { Btn } from "../ui";
import { Apple } from "lucide-react";
import BrandMark from "../BrandMark";

const ORBS = [
  { left: "12%", top: "20%", color: "var(--c-cool)", delay: "0ms" },
  { left: "82%", top: "26%", color: "var(--c-warning)", delay: "220ms" },
  { left: "22%", top: "68%", color: "var(--c-warm)", delay: "420ms" },
  { left: "72%", top: "74%", color: "var(--c-cool)", delay: "620ms" },
];

const CSS = `
@keyframes rd-splash-orb {
  0%, 100% { transform: translateY(0) scale(1); opacity: .64; }
  50% { transform: translateY(-10px) scale(1.08); opacity: 1; }
}
@keyframes rd-splash-line {
  0% { stroke-dashoffset: 180; opacity: .18; }
  45% { opacity: .56; }
  100% { stroke-dashoffset: 0; opacity: .22; }
}
@keyframes rd-splash-rise {
  from { opacity: 0; transform: translateY(16px) scale(.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .rd-splash-orb,
  .rd-splash-line,
  .rd-splash-rise { animation: none !important; }
}
`;

export default function Splash() {
  const go = useApp((s) => s.go);
  return (
    <div className="flex-1 flex flex-col justify-between px-6 pt-14 pb-10 relative overflow-hidden">
      <style>{CSS}</style>
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(110% 78% at 50% 0%, rgba(52,226,192,.16), transparent 62%), radial-gradient(80% 55% at 50% 94%, rgba(255,106,61,.15), transparent 64%)",
        }}
      />
      <div
        className="absolute left-1/2 top-12 h-[300px] w-[300px] -translate-x-1/2 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(52,226,192,.16), transparent 62%)",
          border: "1px solid rgba(255,255,255,.05)",
        }}
      >
        <svg
          viewBox="0 0 300 300"
          className="absolute inset-0"
          aria-hidden="true"
        >
          <path
            className="rd-splash-line"
            d="M44 210 C92 126 142 260 214 96 C232 56 256 70 274 92"
            fill="none"
            stroke="rgba(191,255,249,.56)"
            strokeWidth="2"
            strokeDasharray="12 10"
            style={{ animation: "rd-splash-line 4.5s ease-in-out infinite" }}
          />
          <circle cx="150" cy="150" r="104" fill="none" stroke="rgba(191,255,249,.14)" />
          <circle cx="150" cy="150" r="68" fill="none" stroke="rgba(191,255,249,.18)" />
        </svg>
        {ORBS.map((orb) => (
          <span
            key={`${orb.left}-${orb.top}`}
            className="rd-splash-orb absolute rounded-full"
            style={{
              left: orb.left,
              top: orb.top,
              width: 12,
              height: 12,
              backgroundColor: orb.color,
              boxShadow: `0 0 22px ${orb.color}`,
              animation: `rd-splash-orb 3.6s ${orb.delay} ease-in-out infinite`,
            }}
          />
        ))}
      </div>

      <div className="relative flex flex-col items-center mt-10 rd-splash-rise">
        <div
          className="mb-6 rounded-[38px] p-3"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,.12), rgba(255,255,255,.03))",
            boxShadow: "0 24px 70px rgba(0,0,0,.28)",
            animation: "rd-splash-rise .55s ease-out both",
          }}
        >
          <BrandMark size={132} />
        </div>
        <h1
          className="font-manrope font-extrabold text-[44px] tracking-tight"
          style={{ color: C.text }}
        >
          Рядом
        </h1>
        <p
          className="font-manrope text-[16px] text-center mt-2 leading-relaxed max-w-[320px]"
          style={{ color: C.text2 }}
        >
          Живая карта людей вокруг: зови на прогулку, кофе или разговор прямо сейчас.
        </p>
        <div className="flex gap-2 mt-5" aria-label="Что есть в приложении">
          {["3D карта", "Темы", "Чаты"].map((label) => (
            <span
              key={label}
              className="px-3 py-1.5 rounded-full font-manrope text-[12px] font-semibold"
              style={{
                color: C.cool,
                backgroundColor: "color-mix(in srgb, var(--c-cool) 13%, transparent)",
                border: "1px solid color-mix(in srgb, var(--c-cool) 24%, transparent)",
              }}
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      <div className="relative flex flex-col gap-3">
        <Btn full variant="ghost" onClick={() => go("onboarding")}>
          <Apple size={18} /> Войти через Apple
        </Btn>
        <Btn full variant="primary" onClick={() => go("onboarding")}>
          Продолжить с Google
        </Btn>
        <p
          className="font-manrope text-[12px] text-center mt-2 px-4"
          style={{ color: C.muted }}
        >
          Продолжая, ты соглашаешься с правилами сообщества и политикой
          приватности.
        </p>
      </div>
    </div>
  );
}
