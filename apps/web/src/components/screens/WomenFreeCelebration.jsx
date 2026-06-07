import { useEffect, useState } from "react";
import { C } from "../../lib/theme";
import { Btn } from "../ui";
import { Heart, Sparkles, Gift } from "lucide-react";

// Экран приветственного подарка для бережного women-first онбординга.
// Показывается СРАЗУ после заполнения профиля, когда gender === 'f'.
// Референс UX: Bumble «women make the first move» — бренд-акцент на заботе о женщинах;
// визуал собран под проект (CSS keyframes + lucide), без внешних библиотек.
// Уважает prefers-reduced-motion: без анимации просто показываем карточку.

const CSS = `
@keyframes wf-pop { 0% { transform: scale(0.6); opacity: 0 } 60% { transform: scale(1.08); opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
@keyframes wf-float { 0% { transform: translateY(0) rotate(0); opacity: 0 } 15% { opacity: 1 } 100% { transform: translateY(-160px) rotate(28deg); opacity: 0 } }
@keyframes wf-fade { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: translateY(0) } }
@media (prefers-reduced-motion: reduce) {
  .wf-pop, .wf-fade { animation: none !important; }
  .wf-spark { display: none !important; }
}
`;

const SPARKS = Array.from({ length: 14 }, (_, i) => i);

export default function WomenFreeCelebration({ name = "", onDone }) {
  const [show, setShow] = useState(true);

  const wrapStyle = {
    background: `radial-gradient(120% 120% at 50% 0%, ${C.warm}22 0%, ${C.bg} 60%)`,
  };
  const iconBoxStyle = {
    width: 108,
    height: 108,
    borderRadius: 32,
    background: `linear-gradient(135deg, ${C.warm}, ${C.cool})`,
    animation: "wf-pop 0.7s ease-out",
    boxShadow: `0 18px 50px ${C.warm}55`,
  };
  const titleStyle = { color: C.text, animation: "wf-fade 0.6s 0.2s both" };
  const textStyle = { color: C.text2, animation: "wf-fade 0.6s 0.35s both" };
  const accentStyle = { color: C.warm };
  const badgeStyle = {
    background: `${C.warm}1f`,
    color: C.warm,
    animation: "wf-fade 0.6s 0.5s both",
  };
  const btnWrapStyle = { animation: "wf-fade 0.6s 0.65s both" };

  // Авто-закрытие через 6.5с на случай, если пользователь не нажмёт кнопку.
  useEffect(() => {
    const t = setTimeout(() => finish(), 6500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (!show) return;
    setShow(false);
    onDone?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center px-8 text-center overflow-hidden"
      style={wrapStyle}
      role="dialog"
      aria-live="polite"
    >
      <style>{CSS}</style>

      {SPARKS.map((i) => {
        const left = (i * 53) % 100;
        const delay = (i % 7) * 0.32;
        const dur = 2.6 + (i % 5) * 0.5;
        const Icon = i % 2 ? Heart : Sparkles;
        const sparkStyle = {
          left: `${left}%`,
          top: "70%",
          animation: `wf-float ${dur}s ${delay}s ease-out infinite`,
          color: i % 3 ? C.warm : C.cool,
        };
        return (
          <span key={i} className="wf-spark absolute" style={sparkStyle}>
            <Icon size={16 + (i % 3) * 6} fill="currentColor" />
          </span>
        );
      })}

      <div
        className="wf-pop relative flex items-center justify-center mb-6"
        style={iconBoxStyle}
      >
        <Gift size={52} color="#fff" />
      </div>

      <h1
        className="wf-fade font-manrope font-bold text-[26px] leading-tight mb-3"
        style={titleStyle}
      >
        {name ? `${name}, добро пожаловать ✨` : "Добро пожаловать ✨"}
      </h1>

      <p
        className="wf-fade font-manrope text-[15px] leading-relaxed mb-1"
        style={textStyle}
      >
        Мы приготовили мягкий старт:{" "}
        <b style={accentStyle}>подсказки, безопасные темы и аккуратный поиск рядом</b>.
        Знакомьтесь в своём темпе — без давления и лишней терминологии.
      </p>

      <div
        className="wf-fade flex items-center gap-1.5 mt-4 px-4 py-2 rounded-full"
        style={badgeStyle}
      >
        <Heart size={15} fill="currentColor" />
        <span className="font-manrope text-[13px] font-semibold">
          Мягкий старт включён
        </span>
      </div>

      <div className="wf-fade w-full max-w-[320px] mt-8" style={btnWrapStyle}>
        <Btn full variant="primary" onClick={finish}>
          Спасибо — на карту!
        </Btn>
      </div>
    </div>
  );
}
