// Переиспользуемые UI-примитивы по дизайн-токенам «Рядом».
import { C, TRUST_LABELS } from "../lib/theme";
import { ShieldCheck, Flag, ChevronLeft, Check } from "lucide-react";

export function Btn({
  children,
  onClick,
  variant = "primary",
  disabled,
  full,
  type = "button",
}) {
  const base =
    "h-[52px] px-5 rounded-[14px] font-manrope font-semibold text-[15px] transition-all duration-200 active:scale-[.98] flex items-center justify-center gap-2 disabled:opacity-40 disabled:active:scale-100";
  const styles = {
    primary: {
      backgroundColor: C.warm,
      color: "#0A0C12",
      boxShadow: "0 4px 16px rgba(255,106,61,.35)",
    },
    cool: {
      backgroundColor: C.cool,
      color: "#06231D",
      boxShadow: "0 4px 16px rgba(52,226,192,.3)",
    },
    ghost: {
      backgroundColor: C.card,
      color: C.text,
      border: `1px solid ${C.hairline}`,
    },
    danger: {
      backgroundColor: "transparent",
      color: C.like,
      border: `1px solid ${C.hairline}`,
    },
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={base}
      style={{ width: full ? "100%" : "auto", ...styles[variant] }}
    >
      {children}
    </button>
  );
}

export function Pill({ active, children, onClick, color }) {
  return (
    <button
      onClick={onClick}
      className="h-9 px-4 rounded-full font-manrope text-[13px] font-semibold whitespace-nowrap transition-all duration-200 active:scale-95 flex items-center gap-1.5"
      style={{
        backgroundColor: active ? color || C.cool : C.card,
        color: active ? "#06231D" : C.text2,
        border: `1px solid ${active ? "transparent" : C.hairline}`,
      }}
    >
      {children}
    </button>
  );
}

export function Tag({ children, selected, onClick }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full font-manrope text-[13.5px] font-medium transition-all duration-200 active:scale-95"
      style={{
        backgroundColor: selected
          ? "color-mix(in srgb, var(--c-cool) 16%, transparent)"
          : C.surface,
        color: selected ? C.cool : C.text2,
        border: `1.5px solid ${selected ? C.cool : C.hairline}`,
      }}
    >
      {selected ? <Check size={13} strokeWidth={3} /> : null}
      {children}
    </button>
  );
}

export function Avatar({
  name,
  gradient = [C.warm, C.cool],
  size = 48,
  online,
}) {
  const initial = (name || "?").trim().charAt(0).toUpperCase();
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        className="w-full h-full rounded-full flex items-center justify-center font-manrope font-bold"
        style={{
          background: `linear-gradient(135deg, ${gradient[0]}, ${gradient[1]})`,
          color: "#0A0C12",
          fontSize: size * 0.4,
        }}
      >
        {initial}
      </div>
      {online ? (
        <span
          className="absolute bottom-0 right-0 rounded-full"
          style={{
            width: size * 0.26,
            height: size * 0.26,
            backgroundColor: C.cool,
            border: `2px solid ${C.bg}`,
          }}
        />
      ) : null}
    </div>
  );
}

export function TrustBadge({ level }) {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
      style={{ backgroundColor: "rgba(52,226,192,.12)", color: C.cool }}
    >
      <ShieldCheck size={12} />
      <span className="font-manrope text-[11px] font-semibold">
        {TRUST_LABELS[level]}
      </span>
    </span>
  );
}

export function ProgressBar({ value }) {
  return (
    <div
      className="w-full h-1.5 rounded-full overflow-hidden"
      style={{ backgroundColor: C.hairline }}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{ width: `${value}%`, backgroundColor: C.warm }}
      />
    </div>
  );
}

export function EmptyState({ icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-8 py-12">
      <div
        className="w-16 h-16 rounded-full flex items-center justify-center mb-4"
        style={{ backgroundColor: C.card }}
      >
        {icon}
      </div>
      <h3
        className="font-manrope font-bold text-[18px]"
        style={{ color: C.text }}
      >
        {title}
      </h3>
      <p
        className="font-manrope text-[14px] mt-1.5 mb-5 leading-relaxed"
        style={{ color: C.text2 }}
      >
        {text}
      </p>
      {action}
    </div>
  );
}

export function ReportButton({ onReport }) {
  return (
    <button
      onClick={onReport}
      className="flex items-center gap-1 px-2.5 py-1 rounded-full active:scale-95 transition-transform"
      style={{ color: C.muted }}
      aria-label="Пожаловаться"
    >
      <Flag size={13} />
      <span className="font-manrope text-[11px] font-medium">Жалоба</span>
    </button>
  );
}

export function Header({ title, onBack, right }) {
  return (
    <div className="flex items-center justify-between px-4 h-14 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        {onBack ? (
          <button
            onClick={onBack}
            aria-label="Назад"
            className="w-9 h-9 -ml-2 rounded-full flex items-center justify-center active:scale-95"
            style={{ color: C.text }}
          >
            <ChevronLeft size={24} />
          </button>
        ) : null}
        <h1
          className="font-manrope font-bold text-[22px] truncate"
          style={{ color: C.text }}
        >
          {title}
        </h1>
      </div>
      {right}
    </div>
  );
}
