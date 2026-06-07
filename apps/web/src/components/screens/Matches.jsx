import { useEffect, useRef, useState } from "react";
import { useApp } from "../../lib/store";
import { C, POSITIVE_REVIEW_TAGS } from "../../lib/theme";
import { Avatar, EmptyState, Btn, ReportButton, Tag } from "../ui";
import { moderateText } from "../../lib/moderation";
import {
  Send,
  Heart,
  Lock,
  Sparkles,
  Crown,
  ChevronLeft,
  Mic,
  Video,
  Pencil,
} from "lucide-react";
import { TypingDots, CountUp } from "../anim";
import StickerReaction from "../StickerReaction";
import ChatMessage from "../ChatMessage";
import MediaComposer from "../MediaComposer";
import { telegramContact } from "../../lib/contact";
import { haptic } from "../../lib/haptics";
import {
  latestIncomingStickerKey,
  stickerMessageKey,
} from "../../lib/stickerDelivery";

export default function Matches() {
  const { matches, chats, sendMessage, me, openCandidate, report } = useApp();
  const [openId, setOpenId] = useState(null);
  const matchCountStyle = { color: C.text2 };

  if (openId) {
    const peer = matches.find((m) => m.id === openId);
    if (!peer) {
      return <EmptyState icon={<Heart size={26} color={C.like} />} title="Чат закрыт" text="Собеседник больше не в списке чатов." action={<Btn variant="primary" onClick={() => setOpenId(null)}>К списку</Btn>} />;
    }
    return <Thread peer={peer} onBack={() => setOpenId(null)} />;
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-4 pb-2">
        <h1
          className="font-manrope font-bold text-[28px]"
          style={{ color: C.text }}
        >
          Чаты
        </h1>
        {matches.length > 0 && (
          <p
            className="font-manrope text-[13px] mt-0.5"
            style={matchCountStyle}
          >
            <CountUp value={matches.length} /> взаимных симпатий рядом
          </p>
        )}
      </div>

      {/* премиум-хук «кому я понравился(ась)» */}
      <PremiumHook />

      {matches.length === 0 ? (
        <EmptyState
          icon={<Heart size={26} color={C.like} />}
          title="Пока нет взаимных симпатий"
          text="Открой карту, посмотри, кто рядом, и отправь симпатию. Совпадёте — откроется чат."
          action={
            <Btn
              variant="primary"
              onClick={() => useApp.getState().setTab("map")}
            >
              На карту
            </Btn>
          }
        />
      ) : (
        <div className="flex-1 overflow-y-auto px-5">
          <div className="flex flex-col">
            {matches.map((m) => {
              const last = (chats[m.id] || [])[chats[m.id]?.length - 1];
              return (
                <button
                  key={m.id}
                  onClick={() => setOpenId(m.id)}
                  className="flex items-center gap-3 py-3 text-left active:opacity-70"
                  style={{ borderBottom: `1px solid ${C.hairline}` }}
                >
                  <Avatar
                    name={m.name}
                    gradient={m.gradient}
                    size={52}
                    online={m.online}
                  />
                  <div className="flex-1 min-w-0">
                    <p
                      className="font-manrope font-semibold text-[15px]"
                      style={{ color: C.text }}
                    >
                      {m.name}, {m.age}
                    </p>
                    <p
                      className="font-manrope text-[13px] truncate"
                      style={{ color: C.text2 }}
                    >
                      {last ? last.text : "Скажи привет 👋"}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PremiumHook() {
  const { isPremium, setMe, go } = useApp();
  if (isPremium) return null;
  return (
    <button
      onClick={() => go("paywall")}
      className="mx-5 mb-3 p-3.5 rounded-[16px] flex items-center gap-3 active:scale-[.99] transition-transform"
      style={{
        background:
          "linear-gradient(120deg, rgba(255,106,61,.16), rgba(255,180,84,.12))",
        border: `1px solid ${C.hairline}`,
      }}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center"
        style={{ backgroundColor: C.warm }}
      >
        <Crown size={20} color="#0A0C12" />
      </div>
      <div className="flex-1 text-left">
        <p
          className="font-manrope font-semibold text-[14px]"
          style={{ color: C.text }}
        >
          3 человека отправили симпатию
        </p>
        <p className="font-manrope text-[12px]" style={{ color: C.text2 }}>
          Открой, кто это, в Рядом+
        </p>
      </div>
      <Lock size={18} color={C.text2} />
    </button>
  );
}

function Thread({ peer, onBack }) {
  const {
    chats,
    sendMessage,
    sendMedia,
    editMessage,
    deleteMessage,
    report,
    reviews,
    submitReview,
    loadThread,
    subscribeThread,
    unmatch,
    block,
  } = useApp();
  const [text, setText] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [mediaMode, setMediaMode] = useState(null);
  const [editing, setEditing] = useState(null);
  const [poppingStickerKey, setPoppingStickerKey] = useState(null);
  const incomingStickerSeenRef = useRef(null);
  const msgs = chats[peer.id] || [];
  const incomingStickerKey = latestIncomingStickerKey(msgs);
  const contact = telegramContact(peer);
  const mediaBtnStyle = { backgroundColor: C.surface, color: C.text };
  const editBarStyle = { backgroundColor: C.surface };
  const editBarText = { color: C.text2 };
  const editCancel = { color: C.warm };
  const unmatchBtnStyle = {
    color: "#A2A9BC",
    border: "1px solid rgba(127,127,127,0.28)",
  };
  const blockBtnStyle = {
    color: "#FF4D6D",
    border: "1px solid rgba(127,127,127,0.28)",
  };
  const typingBubbleStyle = {
    backgroundColor: C.surface,
    border: "1px solid " + C.hairline,
  };
  const reviewed = reviews[peer.id]?.revealed;

  // Realtime через SSE: сервер пушит тред при реальном изменении; при ошибке
  // EventSource переподключается сам + мягкий polling-fallback внутри subscribeThread.
  useEffect(() => {
    if (!peer?.id) return;
    const unsubscribe = subscribeThread(peer.id);
    return unsubscribe;
  }, [peer?.id, subscribeThread]);

  useEffect(() => {
    if (incomingStickerKey == null) return;
    if (incomingStickerSeenRef.current == null) {
      incomingStickerSeenRef.current = incomingStickerKey;
      return;
    }
    if (incomingStickerSeenRef.current === incomingStickerKey) return;

    incomingStickerSeenRef.current = incomingStickerKey;
    setPoppingStickerKey(incomingStickerKey);
    haptic("sticker");
    const timer = setTimeout(() => setPoppingStickerKey(null), 900);
    return () => clearTimeout(timer);
  }, [incomingStickerKey]);

  const startEdit = (m) => {
    if (m.id == null) return;
    setEditing({ id: m.id });
    setText(m.text || "");
    setErr(null);
  };

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    const mod = await moderateText(t, { allowPending: true });
    setBusy(false);
    if (!mod.allowed) {
      setErr(mod.reason);
      return;
    }
    if (editing) {
      editMessage(peer.id, editing.id, t);
      setEditing(null);
      setText("");
      setErr(null);
      return;
    }
    sendMessage(peer.id, t);
    setText("");
    setErr(null);
    // Лёгкий индикатор «печатает…» у собеседника (как в Zenly/Telegram).
    setPeerTyping(true);
    setTimeout(() => setPeerTyping(false), 1800);
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* шапка чата */}
      <div
        className="flex items-center gap-2 px-3 h-16 shrink-0"
        style={{ borderBottom: `1px solid ${C.hairline}` }}
      >
        <button
          onClick={onBack}
          aria-label="Назад к чатам"
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ color: C.text }}
        >
          <ChevronLeft size={24} />
        </button>
        <Avatar
          name={peer.name}
          gradient={peer.gradient}
          size={40}
          online={peer.online}
        />
        <div className="flex-1">
          <p
            className="font-manrope font-semibold text-[15px]"
            style={{ color: C.text }}
          >
            {peer.name}
          </p>
          <p
            className="font-manrope text-[12px]"
            style={{ color: peer.online ? C.cool : C.muted }}
          >
            {peer.online ? "онлайн" : "был(а) недавно"}
          </p>
        </div>
        <button
          onClick={() => {
            unmatch(peer.id);
            onBack();
          }}
          className="px-2.5 h-8 rounded-full font-manrope text-[12px] font-semibold"
          style={unmatchBtnStyle}
        >
          Разойтись
        </button>
        <button
          onClick={() => {
            block(peer.id);
            onBack();
          }}
          className="px-2.5 h-8 rounded-full font-manrope text-[12px] font-semibold"
          style={blockBtnStyle}
        >
          Блок
        </button>
        <ReportButton
          onReport={() => {
            report(peer.id, "чат");
            onBack();
          }}
        />
      </div>

      {/* подсказка безопасности */}
      <div
        className="mx-4 mt-3 p-2.5 rounded-xl flex items-center gap-2"
        style={{
          backgroundColor: C.surface,
          border: `1px solid ${C.hairline}`,
        }}
      >
        <Lock size={14} color={C.cool} />
        <p className="font-manrope text-[12px]" style={{ color: C.text2 }}>
          Пиши здесь: сообщение появляется сразу. Фото и контакты — только по
          взаимному согласию.
        </p>
      </div>

      <TelegramContactBox contact={contact} peerName={peer.name} />

      {/* лента сообщений */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-2">
        {msgs.map((m, i) => {
          const mine = m.from === "me";
          return (
            <ChatMessage
              key={m.id ?? `${m.ts}-${i}`}
              m={m}
              mine={mine}
              emphasizeSticker={
                !mine && poppingStickerKey === stickerMessageKey(m)
              }
              onEditStart={startEdit}
              onDelete={(scope) => deleteMessage(peer.id, m.id, scope)}
            />
          );
        })}
        {peerTyping && (
          <div
            className="self-start max-w-[78%] px-3.5 py-2.5 rounded-[16px]"
            style={typingBubbleStyle}
          >
            <TypingDots />
          </div>
        )}
        {!reviewed && msgs.length >= 1 && (
          <button
            onClick={() => setShowReview(true)}
            className="self-center mt-3 flex items-center gap-2 px-4 py-2 rounded-full font-manrope text-[13px] font-semibold"
            style={{ backgroundColor: "rgba(255,106,61,.12)", color: C.warm }}
          >
            <Sparkles size={14} /> Оставить добрый отзыв
          </button>
        )}
      </div>

      {err && (
        <p
          className="font-manrope text-[12px] px-4 pb-1"
          style={{ color: C.like }}
        >
          {err}
        </p>
      )}

      {/* стикеры: реально летят собеседнику (kind: sticker) */}
      <div className="px-3 pt-1">
        <StickerReaction
          onSend={(emoji) => sendMessage(peer.id, emoji, "sticker")}
          title=""
          compact
        />
      </div>

      {editing && (
        <div className="flex items-center gap-2 px-4 pt-1" style={editBarStyle}>
          <Pencil size={14} color={C.warm} />
          <span className="font-manrope text-[12px] flex-1" style={editBarText}>
            Редактирование сообщения
          </span>
          <button
            onClick={() => {
              setEditing(null);
              setText("");
            }}
            className="font-manrope text-[12px] font-semibold"
            style={editCancel}
          >
            Отмена
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 px-3 pt-1">
        <button
          onClick={() => setMediaMode("voice")}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={mediaBtnStyle}
          aria-label="Голосовое"
        >
          <Mic size={18} />
        </button>
        <button
          onClick={() => setMediaMode("circle")}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={mediaBtnStyle}
          aria-label="Кружок"
        >
          <Video size={18} />
        </button>
      </div>

      {/* ввод */}
      <div
        className="flex items-center gap-2 p-3"
        style={{ borderTop: `1px solid ${C.hairline}` }}
      >
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setErr(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Сообщение…"
          className="flex-1 h-[46px] px-4 rounded-full font-manrope text-[14px] outline-none"
          style={{
            backgroundColor: C.surface,
            color: C.text,
            border: `1px solid ${C.hairline}`,
          }}
        />
        <button
          onClick={send}
          disabled={busy || !text.trim()}
          className="w-[46px] h-[46px] rounded-full flex items-center justify-center disabled:opacity-40"
          style={{ backgroundColor: C.warm }}
        >
          <Send size={20} color="#0A0C12" />
        </button>
      </div>

      {mediaMode && (
        <MediaComposer
          mode={mediaMode}
          onClose={() => setMediaMode(null)}
          onSend={(p) => {
            sendMedia(peer.id, p);
            setMediaMode(null);
          }}
        />
      )}

      {showReview && (
        <ReviewSheet
          peer={peer}
          onClose={() => setShowReview(false)}
          onSubmit={(tags) => {
            submitReview(peer.id, tags);
            setShowReview(false);
          }}
        />
      )}
    </div>
  );
}

function TelegramContactBox({ contact, peerName }) {
  return (
    <div
      className="mx-4 mt-2 p-2.5 rounded-xl flex items-center gap-2"
      style={{
        backgroundColor: contact.available
          ? "rgba(52,226,192,.10)"
          : C.surface,
        border: `1px solid ${contact.available ? C.cool : C.hairline}`,
      }}
    >
      <Send size={14} color={contact.available ? C.cool : C.text2} />
      <div className="flex-1 min-w-0">
        <p className="font-manrope text-[12px]" style={{ color: C.text2 }}>
          Telegram после взаимной симпатии
        </p>
        {contact.available ? (
          <a
            href={contact.url}
            target="_blank"
            rel="noreferrer"
            className="font-manrope text-[13px] font-semibold truncate block"
            style={{ color: C.cool }}
          >
            {peerName}: {contact.label}
          </a>
        ) : (
          <p
            className="font-manrope text-[13px] font-semibold truncate"
            style={{ color: C.text }}
          >
            {contact.label} — спроси в чате.
          </p>
        )}
      </div>
    </div>
  );
}

function ReviewSheet({ peer, onClose, onSubmit }) {
  const [sel, setSel] = useState([]);
  const toggle = (t) =>
    setSel((c) => (c.includes(t) ? c.filter((x) => x !== t) : [...c, t]));
  return (
    <div
      className="absolute inset-0 z-30 flex items-end"
      style={{ backgroundColor: "rgba(0,0,0,.6)" }}
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-[24px] p-5 pb-8"
        style={{ backgroundColor: C.surface }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-10 h-1 rounded-full mx-auto mb-4"
          style={{ backgroundColor: C.hairline }}
        />
        <h2
          className="font-manrope font-bold text-[20px]"
          style={{ color: C.text }}
        >
          Отзыв о {peer.name}
        </h2>
        <p
          className="font-manrope text-[13px] mt-1 mb-4"
          style={{ color: C.text2 }}
        >
          Только тёплые слова. Отзыв откроется, когда оба напишут друг другу —
          без обид и мести.
        </p>
        <div className="flex flex-wrap gap-2 mb-5">
          {POSITIVE_REVIEW_TAGS.map((t) => (
            <Tag key={t} selected={sel.includes(t)} onClick={() => toggle(t)}>
              {t}
            </Tag>
          ))}
        </div>
        <Btn
          full
          variant="primary"
          disabled={sel.length === 0}
          onClick={() => onSubmit(sel)}
        >
          Отправить отзыв
        </Btn>
      </div>
    </div>
  );
}
