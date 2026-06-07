import { useState, useCallback } from "react";
import { C } from "../lib/theme";
import { haptic } from "../lib/haptics";

// Стикер-реакции «как у Zenly»: тап по эмодзи → вибрация + стикер растёт
// и «взлетает» с пружинной анимацией. При открытии профиля и в чате.
// Референс UX: Zenly stickers; визуал — CSS keyframes rd-sticker-fly (global.css).

export const DEFAULT_STICKERS = [
  "👋",
  "🔥",
  "❤️",
  "😄",
  "👍",
  "☕",
  "🙌",
  "😎",
];

export default function StickerReaction({
  stickers = DEFAULT_STICKERS,
  onSend,
  title = "Отправь стикер",
  compact = false,
}) {
  const [flying, setFlying] = useState([]);

  const fire = useCallback(
    (emoji) => {
      haptic("sticker");
      const id = Date.now() + Math.random();
      // Разлёт веером + поворот — чтобы серия тапов смотрелась живо, а не столбиком.
      const dx = Math.round((Math.random() * 2 - 1) * 48);
      const rot = Math.round((Math.random() * 2 - 1) * 26);
      setFlying((f) => [...f, { id, emoji, dx, rot }]);
      setTimeout(() => setFlying((f) => f.filter((x) => x.id !== id)), 1100);
      onSend?.(emoji);
    },
    [onSend],
  );

  const barStyle = {
    background: C.card,
    border: `1px solid ${C.hairline}`,
    borderRadius: 18,
  };
  const flyStyleFor = (s) => ({
    fontSize: 46,
    animation:
      "rd-sticker-fly 1.05s cubic-bezier(0.22, 0.61, 0.36, 1) forwards",
    "--dx": (s.dx || 0) + "px",
    "--rot": (s.rot || 0) + "deg",
  });
  const titleStyle = { color: C.text2 };
  const btnStyle = { fontSize: compact ? 22 : 26, lineHeight: 1 };

  return (
    <div className="relative">
      {/* летящие стикеры */}
      <div className="pointer-events-none absolute left-1/2 bottom-full z-20">
        {flying.map((s) => (
          <span
            key={s.id}
            className="absolute rd-sticker"
            style={flyStyleFor(s)}
          >
            {s.emoji}
          </span>
        ))}
      </div>

      <div
        className="flex items-center gap-1 px-2 py-1.5 overflow-x-auto no-scrollbar"
        style={barStyle}
      >
        {!compact && (
          <span
            className="font-manrope text-[11px] mr-1 shrink-0"
            style={titleStyle}
          >
            {title}
          </span>
        )}
        {stickers.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => fire(emoji)}
            className="rd-press shrink-0 w-9 h-9 flex items-center justify-center rounded-full"
            style={btnStyle}
            aria-label={`Стикер ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
