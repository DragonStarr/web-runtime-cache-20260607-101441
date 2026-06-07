// Свайп-дек (карточки «влево/вправо») на чистом React — без тяжёлых библиотек.
// REFERENCE (июнь 2026): dev.to «Tinder-style Card Swipe in Next.js / React 19»
// (pointer-events + useState, без react-tinder-card) + продуктовый референс Twinby/Tinder.
// Данные из /api/geo (фаззи-коорды + k-anon), ранжирование через applyAllFilters.
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../../lib/store";
import { C, TOPICS } from "../../lib/theme";
import { MOSCOW, formatZone, haversine } from "../../lib/geo";
import { applyAllFilters } from "../../lib/filters";
import { sortCandidates, SORT_MODES } from "../../lib/sort";
import { matchReasons } from "../../lib/features";
import { SEED_USERS } from "../../lib/seed";
import {
  Heart,
  X,
  BadgeCheck,
  MapPin,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import { HeartBurst, Confetti, CandidateSkeleton } from "../anim";

const SWIPE_THRESHOLD = 110;
const EMPTY_META = {};
const EMPTY_STYLE = {};

function topicMeta(t) {
  return TOPICS.find((x) => x.id === t) || EMPTY_META;
}

function localGeoFallback({ center, topic, ageMin, ageMax, radius }) {
  const maxRadius = Number(radius) || 6000;
  const users = SEED_USERS.map((u) => {
    const loc = { lat: u.trueLat, lng: u.trueLng };
    const distance = Math.round(haversine(center, loc));
    return {
      ...u,
      photo: null,
      fuzzedLat: loc.lat,
      fuzzedLng: loc.lng,
      distance,
      online: Date.now() - u.lastActive < 3.6e6,
      kAnon: true,
    };
  })
    .filter((u) => u.distance <= maxRadius)
    .filter((u) => (topic && topic !== "all" ? u.topic === topic : true))
    .filter((u) => (ageMin ? u.age >= Number(ageMin) : true))
    .filter((u) => (ageMax ? u.age <= Number(ageMax) : true));

  return { users };
}

export default function SwipeDeck() {
  const {
    me,
    geo,
    topic,
    filters,
    swipe,
    openCandidate,
    setTab,
    sortMode,
    setSortMode,
  } = useApp();
  const center = geo.fuzzedLoc || MOSCOW;
  const f = filters || { ageMin: 18, ageMax: 99, radius: 6000 };

  const [raw, setRaw] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [idx, setIdx] = useState(0);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [matchUser, setMatchUser] = useState(null);
  const [likeBurst, setLikeBurst] = useState(0);
  const startRef = useRef(null);
  const dragRef = useRef({ x: 0, y: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/geo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          center,
          topic,
          ageMin: f.ageMin,
          ageMax: f.ageMax,
          radius: f.radius,
          whoCanSee: geo.whoCanSee,
          ghostMode: geo.ghostMode,
        }),
      });
      if (!res.ok) throw new Error("geo " + res.status);
      const json = await res.json();
      setRaw((json.users || []).filter((u) => u.kAnon));
      setIdx(0);
    } catch (e) {
      if (import.meta.env.DEV) {
        const json = localGeoFallback({
          center,
          topic,
          ageMin: f.ageMin,
          ageMax: f.ageMax,
          radius: f.radius,
        });
        setRaw((json.users || []).filter((u) => u.kAnon));
        setIdx(0);
        return;
      }
      setError("Не удалось загрузить анкеты. Попробуй ещё раз.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    center.lat,
    center.lng,
    topic,
    f.ageMin,
    f.ageMax,
    f.radius,
    geo.whoCanSee,
    geo.ghostMode,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  // Мультифильтр по всем осям (тема тоже учитывается).
  const filterArg = { ...f, topic };
  const deck = sortCandidates(applyAllFilters(me, raw, filterArg), sortMode);
  const card = deck[idx];
  const next1 = deck[idx + 1];

  const finish = (user, action) => {
    if (!user) return;
    if (action === "like") setLikeBurst((n) => n + 1);
    setIdx((i) => i + 1);
    setDrag({ x: 0, y: 0, active: false });
    dragRef.current = { x: 0, y: 0 };
    // Мэтч подтверждает сервер (взаимный лайк) — показываем экран только тогда.
    Promise.resolve(swipe(user, action)).then((isMatch) => {
      if (isMatch && action === "like") setMatchUser(user);
    });
  };

  const onPointerDown = (e) => {
    startRef.current = { x: e.clientX, y: e.clientY };
    setDrag({ x: 0, y: 0, active: true });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      void err;
    }
  };
  const onPointerMove = (e) => {
    if (!startRef.current) return;
    const nx = e.clientX - startRef.current.x;
    const ny = e.clientY - startRef.current.y;
    dragRef.current = { x: nx, y: ny };
    setDrag({ x: nx, y: ny, active: true });
  };
  const onPointerUp = () => {
    if (!startRef.current) return;
    startRef.current = null;
    const dx = dragRef.current.x;
    if (card && dx > SWIPE_THRESHOLD) return finish(card, "like");
    if (card && dx < -SWIPE_THRESHOLD) return finish(card, "skip");
    setDrag({ x: 0, y: 0, active: false });
    dragRef.current = { x: 0, y: 0 };
  };

  const titleStyle = { color: C.text };
  const subStyle = { color: C.text2 };
  const mutedStyle = { color: C.muted };
  const skipBtnStyle = {
    backgroundColor: C.card,
    border: "1px solid " + C.hairline,
  };
  const likeBtnStyle = { backgroundColor: C.like };
  const refreshBtnStyle = {
    backgroundColor: C.surface,
    color: C.text,
    border: "1px solid " + C.hairline,
  };
  const msgBtnStyle = { backgroundColor: C.like, color: "#fff" };
  const behindStyle = {
    transform: "scale(0.94) translateY(14px)",
    opacity: 0.55,
    pointerEvents: "none",
  };

  if (matchUser) {
    const mg = Array.isArray(matchUser.gradient)
      ? matchUser.gradient
      : [C.warm, C.cool];
    const matchGradStyle = {
      background: "linear-gradient(160deg, " + mg[0] + ", " + mg[1] + ")",
    };
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
        <Confetti />
        <div className="w-24 h-24 rounded-[28px] mb-6" style={matchGradStyle} />
        <h1 className="font-manrope font-bold text-[28px]" style={titleStyle}>
          Взаимная симпатия! 🎉
        </h1>
        <p className="font-manrope text-[15px] mt-2 mb-8" style={subStyle}>
          Вы с {matchUser.name} понравились друг другу. Напиши первым — это
          ценят.
        </p>
        <button
          onClick={() => {
            setMatchUser(null);
            setTab("matches");
          }}
          className="w-full h-[52px] rounded-[14px] font-manrope font-semibold text-[15px]"
          style={msgBtnStyle}
        >
          Написать сообщение
        </button>
        <button
          onClick={() => setMatchUser(null)}
          className="font-manrope text-[14px] mt-4 font-medium"
          style={mutedStyle}
        >
          Смотреть дальше
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="px-5 pt-4 pb-2">
        <h2 className="font-manrope font-bold text-[22px]" style={titleStyle}>
          Люди рядом
        </h2>
        <p className="font-manrope text-[12px] mt-1" style={mutedStyle}>
          Нравится — вправо, пропустить — влево. Фильтры общие с картой.
        </p>
        <SortChips mode={sortMode} onPick={setSortMode} />
      </div>

      <div className="flex-1 relative px-5 pb-2 overflow-hidden">
        {loading && (
          <div className="absolute inset-0 flex flex-col gap-3 pt-2">
            <CandidateSkeleton />
            <CandidateSkeleton />
            <CandidateSkeleton />
            <p
              className="font-manrope text-[13px] text-center mt-1"
              style={subStyle}
            >
              Ищу людей рядом…
            </p>
          </div>
        )}
        {!loading && error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <p className="font-manrope text-[14px] mb-4" style={subStyle}>
              {error}
            </p>
            <button
              onClick={load}
              className="px-4 h-10 rounded-full font-manrope text-[13px] font-semibold"
              style={refreshBtnStyle}
            >
              <RotateCcw size={14} className="inline mr-1" /> Обновить
            </button>
          </div>
        )}
        {!loading && !error && !card && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
            <p
              className="font-manrope text-[15px] font-semibold mb-1"
              style={titleStyle}
            >
              На сегодня всё
            </p>
            <p className="font-manrope text-[13px]" style={subStyle}>
              По этим фильтрам анкет больше нет. Расширь радиус или возраст на
              карте либо загляни позже.
            </p>
            <button
              onClick={load}
              className="mt-4 px-4 h-10 rounded-full font-manrope text-[13px] font-semibold"
              style={refreshBtnStyle}
            >
              <RotateCcw size={14} className="inline mr-1" /> Обновить
            </button>
          </div>
        )}

        {!loading && !error && card && (
          <div className="absolute inset-0">
            {next1 && <SwipeCard user={next1} me={me} style={behindStyle} />}
            <SwipeCard
              user={card}
              me={me}
              onClick={() => openCandidate(card)}
              drag={drag}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
          </div>
        )}
      </div>

      {!loading && !error && card && (
        <div className="flex items-center justify-center gap-6 p-4">
          <button
            onClick={() => finish(card, "skip")}
            className="w-16 h-16 rounded-full flex items-center justify-center active:scale-95 transition-transform"
            style={skipBtnStyle}
            aria-label="Пропустить"
          >
            <X size={28} color={C.text2} />
          </button>
          <button
            onClick={() => finish(card, "like")}
            className="relative w-20 h-20 rounded-full flex items-center justify-center active:scale-95 transition-transform"
            style={likeBtnStyle}
            aria-label="Нравится"
          >
            <HeartBurst trigger={likeBurst} emoji="❤️" />
            <Heart size={34} color="#fff" fill="#fff" />
          </button>
        </div>
      )}
    </div>
  );
}

function SortChips({ mode, onPick }) {
  return (
    <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
      {SORT_MODES.map((s) => {
        const active = s.id === mode;
        const chipStyle = {
          backgroundColor: active ? C.like : C.card,
          color: active ? "#fff" : C.text2,
          border: "1px solid " + (active ? C.like : C.hairline),
        };
        return (
          <button
            key={s.id}
            onClick={() => onPick(s.id)}
            className="shrink-0 px-3 h-8 rounded-full font-manrope text-[12px] font-semibold active:scale-95 transition-transform"
            style={chipStyle}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

function SwipeCard({
  user,
  me,
  drag,
  onClick,
  style,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}) {
  const grad = Array.isArray(user.gradient) ? user.gradient : [C.warm, C.cool];
  const meta = topicMeta(user.topic);
  const reasons = matchReasons(me, user, {});
  const compat = typeof user.compat === "number" ? user.compat : 0;
  const dx = (drag && drag.x) || 0;
  const dyv = (drag && drag.y) || 0;
  const rot = Math.max(-12, Math.min(12, dx / 12));
  const verified = user.verified === true || user.photoStatus === "approved";

  const base = {
    background: "linear-gradient(160deg, " + grad[0] + ", " + grad[1] + ")",
  };
  let cardStyle = Object.assign({}, base, style || EMPTY_STYLE);
  if (drag) {
    const dragStyle = {
      transform:
        "translate(" + dx + "px, " + dyv + "px) rotate(" + rot + "deg)",
      transition: drag.active ? "none" : "transform 0.25s ease",
      touchAction: "none",
      cursor: "grab",
    };
    cardStyle = Object.assign({}, cardStyle, dragStyle);
  }

  const badgeStyle = { backgroundColor: "rgba(0,0,0,0.45)", color: "#fff" };
  const likeHintStyle = {
    backgroundColor: "rgba(52,226,192,0.92)",
    color: "#06281f",
  };
  const nopeHintStyle = {
    backgroundColor: "rgba(255,77,109,0.92)",
    color: "#fff",
  };
  const initialStyle = { color: "rgba(255,255,255,0.9)" };
  const plateStyle = {
    background: "linear-gradient(to top, rgba(0,0,0,0.82), rgba(0,0,0,0))",
  };
  const whiteStyle = { color: "#fff" };
  const whiteDimStyle = { color: "rgba(255,255,255,0.88)" };

  return (
    <div
      className="absolute inset-x-5 top-1 bottom-2 rounded-[22px] overflow-hidden flex flex-col justify-end select-none"
      style={cardStyle}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
        <span
          className="px-2.5 py-1 rounded-full font-manrope text-[12px] font-bold"
          style={badgeStyle}
        >
          {meta.name || "Рядом"}
        </span>
        <span
          className="px-2.5 py-1 rounded-full font-manrope text-[12px] font-bold"
          style={badgeStyle}
        >
          {compat}% совпадение
        </span>
      </div>

      {drag && dx > 40 && (
        <span
          className="absolute top-16 left-5 px-3 py-1 rounded-lg font-manrope font-extrabold text-[20px] rotate-[-15deg]"
          style={likeHintStyle}
        >
          LIKE
        </span>
      )}
      {drag && dx < -40 && (
        <span
          className="absolute top-16 right-5 px-3 py-1 rounded-lg font-manrope font-extrabold text-[20px] rotate-[15deg]"
          style={nopeHintStyle}
        >
          NOPE
        </span>
      )}

      <span
        className="absolute top-10 right-6 text-[120px] font-manrope font-bold opacity-25 leading-none"
        style={initialStyle}
      >
        {(user.name || "?").charAt(0)}
      </span>

      <div className="relative w-full p-4" style={plateStyle} onClick={onClick}>
        <div className="flex items-center gap-2">
          <h1 className="font-manrope font-bold text-[24px]" style={whiteStyle}>
            {user.name}, {user.age}
          </h1>
          {verified && <BadgeCheck size={20} color="#34E2C0" />}
        </div>
        <p
          className="flex items-center gap-1 font-manrope text-[13px] mt-1"
          style={whiteDimStyle}
        >
          <MapPin size={13} /> {formatZone(user.distance)} · зона, не точка
        </p>
        {user.status ? (
          <p className="font-manrope text-[13px] mt-2" style={whiteDimStyle}>
            «{user.status}»
          </p>
        ) : null}
        {reasons.length > 0 && (
          <p
            className="flex items-center gap-1 font-manrope text-[12px] mt-2"
            style={whiteDimStyle}
          >
            <Sparkles size={12} /> {reasons[0]}
          </p>
        )}
      </div>
    </div>
  );
}
