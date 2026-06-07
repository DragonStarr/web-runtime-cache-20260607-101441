import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { Btn } from "../ui";
import { MapPin, Apple } from "lucide-react";

export default function Splash() {
  const go = useApp((s) => s.go);
  return (
    <div className="flex-1 flex flex-col justify-between px-6 pt-20 pb-10 relative overflow-hidden">
      {/* мягкое свечение-фон карты */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(120% 80% at 50% 0%, rgba(52,226,192,.10), transparent 60%), radial-gradient(100% 60% at 50% 100%, rgba(255,106,61,.10), transparent 60%)",
        }}
      />
      <div className="relative flex flex-col items-center mt-16">
        <div
          className="w-20 h-20 rounded-[26px] flex items-center justify-center mb-6"
          style={{
            background: `linear-gradient(135deg, ${C.cool}, ${C.warm})`,
            boxShadow: "0 10px 40px rgba(52,226,192,.35)",
          }}
        >
          <MapPin size={40} color="#0A0C12" strokeWidth={2.5} />
        </div>
        <h1
          className="font-manrope font-bold text-[40px] tracking-tight"
          style={{ color: C.text }}
        >
          Рядом
        </h1>
        <p
          className="font-manrope text-[16px] text-center mt-2 leading-relaxed"
          style={{ color: C.text2 }}
        >
          Живая карта людей вокруг. Знакомься по интересам и настроению —
          безопасно.
        </p>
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
