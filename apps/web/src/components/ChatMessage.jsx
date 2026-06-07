import { useRef, useState } from "react";
import { C } from "../lib/theme";
import { Play, Pause, Pencil, Trash2, MoreHorizontal } from "lucide-react";
import { canEditMessage, canDeleteForEveryone } from "../lib/messageActions";

function fmtDur(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + r.toString().padStart(2, "0");
}

// Одно сообщение чата: текст / стикер / голосовое / кружок + меню действий.
export default function ChatMessage({ m, mine, onEditStart, onDelete }) {
  const [menu, setMenu] = useState(false);
  const [playing, setPlaying] = useState(false);
  const mediaRef = useRef(null);

  const hasId = m.id != null;
  const editable = canEditMessage(m, Date.now());
  const delAll = canDeleteForEveryone(m);

  const meBubble = { backgroundColor: C.warm, color: "#0A0C12" };
  const themBubble = {
    backgroundColor: C.surface,
    color: C.text,
    border: "1px solid " + C.hairline,
  };
  const menuStyle = {
    backgroundColor: C.card,
    border: "1px solid " + C.hairline,
  };
  const menuText = { color: C.text };
  const dangerText = { color: "#FF4D6D" };
  const editedStyle = { opacity: 0.6, fontSize: "11px", marginLeft: "6px" };
  const durStyle = { color: mine ? "#0A0C12" : C.text };

  const align = mine ? "self-end items-end" : "self-start items-start";

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!el) return;
    if (playing) el.pause();
    else el.play().catch(() => {});
  };

  let bubble = null;
  if (m.kind === "sticker") {
    bubble = (
      <div className="text-[40px] leading-none rd-sticker-pop">{m.text}</div>
    );
  } else if (m.kind === "voice") {
    bubble = (
      <div
        className="flex items-center gap-2 px-3.5 py-2.5 rounded-[16px] max-w-[78%]"
        style={mine ? meBubble : themBubble}
      >
        <button
          onClick={togglePlay}
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
          style={mine ? themBubble : meBubble}
          aria-label="Воспроизвести"
        >
          {playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="h-[3px] w-24 rounded-full bg-current opacity-40" />
        <span className="font-manrope text-[12px]" style={durStyle}>
          {fmtDur(m.durationMs)}
        </span>
        <audio
          ref={mediaRef}
          src={m.mediaUrl}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          className="hidden"
        />
      </div>
    );
  } else if (m.kind === "circle") {
    bubble = (
      <video
        ref={mediaRef}
        src={m.mediaUrl}
        controls
        playsInline
        className="w-[160px] h-[160px] rounded-full object-cover"
        style={meBubble}
      />
    );
  } else {
    bubble = (
      <div
        className="max-w-[78%] px-3.5 py-2.5 rounded-[16px] font-manrope text-[14px]"
        style={mine ? meBubble : themBubble}
      >
        {m.text}
        {m.edited && <span style={editedStyle}>изм.</span>}
      </div>
    );
  }

  return (
    <div className={"relative flex flex-col gap-1 " + align}>
      <div className="flex items-center gap-1">
        {mine && hasId && (
          <button
            onClick={() => setMenu((v) => !v)}
            className="w-6 h-6 rounded-full flex items-center justify-center opacity-50"
            aria-label="Действия"
          >
            <MoreHorizontal size={16} color={C.text2} />
          </button>
        )}
        {bubble}
      </div>
      {menu && hasId && (
        <div
          className="rounded-[12px] overflow-hidden text-[13px] font-manrope"
          style={menuStyle}
        >
          {editable && (
            <button
              onClick={() => {
                onEditStart(m);
                setMenu(false);
              }}
              className="flex items-center gap-2 px-3 py-2 w-full"
              style={menuText}
            >
              <Pencil size={14} /> Изменить
            </button>
          )}
          <button
            onClick={() => {
              onDelete("me");
              setMenu(false);
            }}
            className="flex items-center gap-2 px-3 py-2 w-full"
            style={menuText}
          >
            <Trash2 size={14} /> Удалить у себя
          </button>
          {delAll && (
            <button
              onClick={() => {
                onDelete("all");
                setMenu(false);
              }}
              className="flex items-center gap-2 px-3 py-2 w-full"
              style={dangerText}
            >
              <Trash2 size={14} /> Удалить у всех
            </button>
          )}
        </div>
      )}
    </div>
  );
}
