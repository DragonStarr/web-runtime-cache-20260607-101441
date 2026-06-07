import { useEffect, useState } from "react";
import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { Btn, ReportButton, EmptyState } from "../ui";
import { SEED_POSTS } from "../../lib/seed";
import { filterMuted } from "../../lib/mute";
import { moderateText } from "../../lib/moderation";
import { Heart, Plus, MapPin, MessageCircle, Loader2 } from "lucide-react";

const MOODS = ["🔥", "💡", "🌅", "🏃", "☕", "🎧", "😌", "🤝"];
const REACTIONS = ["❤️", "🙌", "🔥", "🤗"];
const SEND_BTN_STYLE = { backgroundColor: C.cool, color: "#0A0C12" };

export default function Feed() {
  const {
    posts,
    setPosts,
    addPost,
    reactPost,
    commentPost,
    me,
    report,
    mutedWords,
  } = useApp();
  const [compose, setCompose] = useState(false);
  // Скрываем посты по mute-словам пользователя (настраивается в Профиле).
  const visiblePosts = filterMuted(posts, mutedWords);

  useEffect(() => {
    if (posts.length === 0) setPosts(SEED_POSTS);
  }, []);

  return (
    <div className="flex-1 flex flex-col relative">
      <div className="px-5 pt-4 pb-3">
        <h1
          className="font-manrope font-bold text-[28px]"
          style={{ color: C.text }}
        >
          На душе
        </h1>
        <p className="font-manrope text-[14px]" style={{ color: C.text2 }}>
          Короткие мысли людей поблизости. Только поддержка.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-4 flex flex-col gap-3">
        {visiblePosts.length === 0 ? (
          <EmptyState
            icon={<MessageCircle size={26} color={C.text2} />}
            title="Лента пуста"
            text="Будь первым — расскажи, что у тебя на душе прямо сейчас."
            action={
              <Btn variant="primary" onClick={() => setCompose(true)}>
                Поделиться
              </Btn>
            }
          />
        ) : (
          visiblePosts.map((p) => (
            <div
              key={p.id}
              className="p-4 rounded-[20px]"
              style={{
                backgroundColor: C.card,
                border: `1px solid ${C.hairline}`,
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-[22px]">{p.mood}</span>
                  <span
                    className="font-manrope font-semibold text-[15px]"
                    style={{ color: C.text }}
                  >
                    {p.author}
                  </span>
                </div>
                <ReportButton onReport={() => report(p.id, "пост")} />
              </div>
              <p
                className="font-manrope text-[15px] leading-relaxed"
                style={{ color: C.text }}
              >
                {p.text}
              </p>
              {p.place && (
                <span
                  className="inline-flex items-center gap-1 mt-2 font-manrope text-[12px]"
                  style={{ color: C.cool }}
                >
                  <MapPin size={12} /> {p.place}
                </span>
              )}
              <div className="flex items-center gap-2 mt-3">
                {REACTIONS.map((r) => (
                  <button
                    key={r}
                    onClick={() => reactPost(p.id)}
                    className="px-2.5 py-1 rounded-full text-[14px] active:scale-90 transition-transform"
                    style={{
                      backgroundColor: C.surface,
                      border: `1px solid ${C.hairline}`,
                    }}
                  >
                    {r}
                  </button>
                ))}
                <span
                  className="ml-auto flex items-center gap-1 font-manrope text-[13px] font-semibold"
                  style={{ color: C.like, fontVariantNumeric: "tabular-nums" }}
                >
                  <Heart size={14} fill={C.like} /> {p.likes}
                </span>
              </div>
              <CommentBox postId={p.id} onComment={commentPost} />
              {p.comments?.length > 0 && (
                <div
                  className="mt-3 pt-3 flex flex-col gap-1.5"
                  style={{ borderTop: `1px solid ${C.hairline}` }}
                >
                  {p.comments.map((c, i) => (
                    <p
                      key={i}
                      className="font-manrope text-[13px]"
                      style={{ color: C.text2 }}
                    >
                      <span style={{ color: C.text, fontWeight: 600 }}>
                        {c.a}:{" "}
                      </span>
                      {c.t}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <button
        onClick={() => setCompose(true)}
        className="absolute right-5 bottom-5 w-14 h-14 rounded-full flex items-center justify-center active:scale-95"
        style={{
          backgroundColor: C.warm,
          boxShadow: "0 8px 24px rgba(255,106,61,.4)",
        }}
      >
        <Plus size={28} color="#0A0C12" />
      </button>

      {compose && (
        <Compose me={me} onClose={() => setCompose(false)} onPost={addPost} />
      )}
    </div>
  );
}

function CommentBox({ postId, onComment }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    const mod = await moderateText(t);
    setBusy(false);
    if (!mod.allowed) return;
    onComment(postId, t);
    setText("");
  };
  return (
    <div className="flex items-center gap-2 mt-3">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
        placeholder="Поддержать комментарием…"
        className="flex-1 font-manrope text-[13px] px-3 py-2 rounded-full outline-none"
        style={{
          backgroundColor: C.surface,
          border: `1px solid ${C.hairline}`,
          color: C.text,
        }}
      />
      <button
        onClick={send}
        disabled={busy || !text.trim()}
        className="px-3 py-2 rounded-full font-manrope text-[13px] font-semibold active:scale-95 transition-transform disabled:opacity-40"
        style={SEND_BTN_STYLE}
      >
        {busy ? "…" : "Отпр."}
      </button>
    </div>
  );
}

function Compose({ me, onClose, onPost }) {
  const [text, setText] = useState("");
  const [mood, setMood] = useState("🔥");
  const [place, setPlace] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const publish = async () => {
    const t = text.trim();
    if (!t) return;
    setBusy(true);
    const mod = await moderateText(t); // проверка ДО показа
    setBusy(false);
    if (!mod.allowed) {
      setErr(mod.reason);
      return;
    }
    onPost({
      id: `p_${Date.now()}`,
      author: me.name || "Ты",
      mood,
      text: t,
      place: place.trim(),
      likes: 0,
      comments: [],
    });
    onClose();
  };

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
          className="font-manrope font-bold text-[20px] mb-3"
          style={{ color: C.text }}
        >
          Что у тебя на душе?
        </h2>
        <div className="flex gap-2 mb-3 overflow-x-auto no-scrollbar">
          {MOODS.map((m) => (
            <button
              key={m}
              onClick={() => setMood(m)}
              className="w-10 h-10 rounded-full text-[20px] shrink-0 flex items-center justify-center"
              style={{
                backgroundColor: mood === m ? "rgba(255,106,61,.18)" : C.card,
                border: `1px solid ${mood === m ? C.warm : C.hairline}`,
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <textarea
          value={text}
          maxLength={180}
          onChange={(e) => {
            setText(e.target.value);
            setErr(null);
          }}
          rows={3}
          placeholder="например: в 700 м водка — кто на дружескую вписку?"
          className="w-full p-3 rounded-[14px] font-manrope text-[15px] outline-none resize-none mb-2"
          style={{
            backgroundColor: C.card,
            color: C.text,
            border: `1px solid ${err ? C.like : C.hairline}`,
          }}
        />
        <input
          value={place}
          onChange={(e) => setPlace(e.target.value)}
          placeholder="Место или тема (необязательно)"
          className="w-full h-[46px] px-4 rounded-[14px] font-manrope text-[14px] outline-none mb-2"
          style={{
            backgroundColor: C.card,
            color: C.text,
            border: `1px solid ${C.hairline}`,
          }}
        />
        {err && (
          <p
            className="font-manrope text-[12px] mb-2"
            style={{ color: C.like }}
          >
            {err}
          </p>
        )}
        <Btn
          full
          variant="primary"
          disabled={busy || !text.trim()}
          onClick={publish}
        >
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Проверяем…
            </>
          ) : (
            "Опубликовать"
          )}
        </Btn>
      </div>
    </div>
  );
}
