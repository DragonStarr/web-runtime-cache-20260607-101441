import { useRef, useState } from "react";
import { C } from "../lib/theme";
import {
  Play,
  Pause,
  Pencil,
  Trash2,
  MoreHorizontal,
  Clock3,
  Check,
  WifiOff,
} from "lucide-react";
import { canEditMessage, canDeleteForEveryone } from "../lib/messageActions";

function fmtDur(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + r.toString().padStart(2, "0");
}

function fmtTime(ts) {
  const d = new Date(ts || Date.now());
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function MessageMeta({ m, mine, overlay = false }) {
  const color = mine ? "#0A0C12" : C.text2;
  const iconProps = { size: 11, strokeWidth: 2.4, color };
  const label = m.pending ? "отправляется" : m.offline ? "ждёт связь" : "доставлено";
  const statusIcon = !mine ? null : m.pending ? (
    <Clock3 {...iconProps} />
  ) : m.offline ? (
    <WifiOff {...iconProps} />
  ) : (
    <Check {...iconProps} />
  );

  return (
    <span
      className={
        "inline-flex items-center justify-end gap-1 font-manrope text-[10px] leading-none tabular-nums " +
        (overlay ? "px-2 py-1 rounded-full" : "mt-1")
      }
      style={{
        color,
        opacity: 0.58,
        backgroundColor: overlay ? "rgba(10,12,18,.46)" : "transparent",
      }}
    >
      <span>{fmtTime(m.ts)}</span>
      {statusIcon && <span aria-label={label}>{statusIcon}</span>}
    </span>
  );
}

// Одно сообщение чата: текст / стикер / голосовое / кружок + меню действий.
export default function ChatMessage({
  m,
  mine,
  emphasizeSticker = false,
  onEditStart,
  onDelete,
}) {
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
      <div className="flex flex-col items-center gap-0.5">
        <div
          className={`text-[48px] leading-none ${emphasizeSticker ? "rd-sticker-pop" : ""}`}
        >
          {m.text}
        </div>
        <MessageMeta m={m} mine={mine} />
      </div>
    );
  } else if (m.kind === "voice") {
    bubble = (
      <div
        className="flex flex-col gap-1 px-3.5 py-2.5 rounded-[16px] max-w-[78%]"
        style={mine ? meBubble : themBubble}
      >
        <div className="flex items-center gap-2">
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
        </div>
        <MessageMeta m={m} mine={mine} />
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
      <div className="relative">
        <video
          ref={mediaRef}
          src={m.mediaUrl}
          controls
          playsInline
          className="w-[160px] h-[160px] rounded-full object-cover"
          style={meBubble}
        />
        <span className="absolute bottom-2 right-2">
          <MessageMeta m={m} mine={mine} overlay />
        </span>
      </div>
    );
  } else {
    bubble = (
      <div
        className="max-w-[78%] px-3.5 py-2.5 rounded-[16px] font-manrope text-[14px]"
        style={mine ? meBubble : themBubble}
      >
        <div className="whitespace-pre-wrap break-words">
          {m.text}
          {m.edited && <span style={editedStyle}>изм.</span>}
        </div>
        <MessageMeta m={m} mine={mine} />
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
