import { useEffect, useRef, useState } from "react";
import { C } from "../lib/theme";
import { haptic } from "../lib/haptics";

// Набор микро-анимаций (копипаст-паттерны Framer/Tailwind-Motion, реализация на чистом CSS).
// Классы rd-* определены в app/global.css и уважают prefers-reduced-motion.

// 1) Skeleton — shimmer-заглушка на время загрузки (вместо пустого экрана).
export function Skeleton({
  w = "100%",
  h = 14,
  r = 10,
  className = "",
  style = {},
}) {
  const s = { width: w, height: h, borderRadius: r, ...style };
  return (
    <span
      className={`rd-shimmer block ${className}`}
      style={s}
      aria-hidden="true"
    />
  );
}

// Скелетон карточки кандидата (список рядом).
export function CandidateSkeleton() {
  const card = {
    background: C.card,
    border: `1px solid ${C.hairline}`,
    borderRadius: 18,
  };
  return (
    <div className="flex items-center gap-3 p-3" style={card}>
      <Skeleton w={52} h={52} r={26} />
      <div className="flex-1">
        <Skeleton w="55%" h={14} />
        <div className="h-2" />
        <Skeleton w="35%" h={10} />
      </div>
    </div>
  );
}

// 2) TypingDots — «печатает…» три прыгающие точки в чате.
export function TypingDots({ color = C.text2 }) {
  const dotAt = (delay) => ({
    width: 6,
    height: 6,
    borderRadius: 3,
    background: color,
    animationDelay: delay,
  });
  return (
    <span className="inline-flex items-center gap-1" aria-label="печатает">
      <span className="rd-dot" style={dotAt("0s")} />
      <span className="rd-dot" style={dotAt("0.15s")} />
      <span className="rd-dot" style={dotAt("0.3s")} />
    </span>
  );
}

// 3) PresencePulse — пульсирующая точка присутствия (online now).
export function PresencePulse({ online = true, size = 10 }) {
  const col = online ? C.cool : C.muted;
  const wrap = { width: size, height: size };
  const ring = { background: col, opacity: 0.6 };
  const dot = {
    width: size,
    height: size,
    background: col,
    border: `2px solid ${C.bg}`,
  };
  return (
    <span className="relative inline-flex" style={wrap}>
      {online && (
        <span
          className="rd-pulse-ring absolute inset-0 rounded-full"
          style={ring}
        />
      )}
      <span className="relative rounded-full" style={dot} />
    </span>
  );
}

// 4) HeartBurst — всплеск сердечек при лайке (рендерится по trigger-ключу).
export function HeartBurst({ trigger = 0, emoji = "❤️" }) {
  const [parts, setParts] = useState([]);
  const last = useRef(0);
  useEffect(() => {
    if (!trigger || trigger === last.current) return;
    last.current = trigger;
    const batch = Array.from({ length: 6 }, (_, i) => ({
      id: `${trigger}-${i}`,
      dx: (i - 2.5) * 16,
      delay: i * 0.04,
    }));
    setParts(batch);
    const t = setTimeout(() => setParts([]), 1000);
    return () => clearTimeout(t);
  }, [trigger]);
  const partStyle = (p) => ({
    fontSize: 22,
    "--dx": `${p.dx}px`,
    animation: `rd-heart 0.9s ${p.delay}s ease-out forwards`,
  });
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {parts.map((p) => (
        <span key={p.id} className="absolute" style={partStyle(p)}>
          {emoji}
        </span>
      ))}
    </span>
  );
}

// 5) Confetti — бурст конфетти на экране мэтча.
export function Confetti({ count = 28 }) {
  const palette = [C.warm, C.cool, C.like, C.warning];
  const bits = Array.from({ length: count }, (_, i) => i);
  const bitStyle = (i) => ({
    left: `${(i * 37) % 100}%`,
    top: "-12px",
    width: 8,
    height: 12,
    background: palette[i % palette.length],
    borderRadius: 2,
    animation: `rd-confetti ${1.6 + (i % 5) * 0.25}s ${(i % 6) * 0.12}s ease-in forwards`,
  });
  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
      aria-hidden="true"
    >
      {bits.map((i) => (
        <span key={i} className="absolute" style={bitStyle(i)} />
      ))}
    </div>
  );
}

// 6) Toast — всплывающее уведомление с авто-закрытием.
export function Toast({ text, tone = "ok", onDone, ms = 2200 }) {
  useEffect(() => {
    if (!text) return;
    haptic(tone === "error" ? "error" : "success");
    const t = setTimeout(() => onDone?.(), ms);
    return () => clearTimeout(t);
  }, [text, tone, ms, onDone]);
  if (!text) return null;
  const bg = tone === "error" ? C.like : tone === "warn" ? C.warning : C.cool;
  const st = {
    background: bg,
    color: "#fff",
    animation: "rd-toast-in 0.3s ease-out",
  };
  return (
    <div
      className="fixed left-1/2 bottom-24 z-[60] -translate-x-1/2 px-4 py-2.5 rounded-2xl font-manrope text-[13px] font-semibold shadow-lg"
      style={st}
      role="status"
    >
      {text}
    </div>
  );
}

// 7) CountUp — плавный счётчик чисел (статы: просмотры/мэтчи).
export function CountUp({ value = 0, ms = 700, className = "", style = {} }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const target = Number(value) || 0;
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      setN(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return (
    <span className={className} style={style}>
      {n}
    </span>
  );
}
