import { useState } from "react";
import { useApp } from "../../lib/store";
import { C, TOPICS } from "../../lib/theme";
import { Avatar, TrustBadge, ReportButton, Header } from "../ui";
import { formatZone } from "../../lib/geo";
import { X, Heart, MapPin, Sparkles } from "lucide-react";
import { interestSimilarity } from "../../lib/matching";
import {
  compatibilityPercent,
  matchReasons,
  icebreakers,
} from "../../lib/features";
import {
  answerCompatibility,
  combinedCompatibility,
} from "../../lib/compatibility";
import { visiblePhotos } from "../../lib/entitlements";
import { Lock } from "lucide-react";
import StickerReaction from "../StickerReaction";
import { PresencePulse, Toast } from "../anim";
import { haptic } from "../../lib/haptics";
import { telegramContact } from "../../lib/contact";

// Человекочитаемое «был(а) N назад» из метки последней активности.
function relativeSeen(ts) {
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин назад`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  return `${d} дн назад`;
}

export default function Candidate() {
  const { activeCandidate: u, me, swipe, go, setTab, report, block } = useApp();
  const blockBtnStyle = {
    color: "#FF4D6D",
    border: "1px solid rgba(127,127,127,0.28)",
  };
  const [matched, setMatched] = useState(false);
  const [toast, setToast] = useState("");

  // Реальный статус присутствия: онлайн считаем по последней активности с сервера.
  // Скорость движения и заряд чужого устройства недоступны и не показываются (приватность).
  const lastActive = Number(u?.lastActive) || 0;
  const liveOnline =
    typeof u?.online === "boolean"
      ? u.online
      : lastActive
        ? Date.now() - lastActive < 3.6e6
        : false;
  const lastSeenLabel = lastActive ? relativeSeen(lastActive) : "";
  const liveChipStyle = {
    backgroundColor: C.card,
    border: `1px solid ${C.hairline}`,
    color: C.text2,
  };

  const onSticker = (emoji) => {
    haptic("sticker");
    // До взаимной симпатии канала доставки нет: стикеры реально летят собеседнику уже в чате.
    setToast(
      `${emoji} — так стикер будет выглядеть в чате после взаимной симпатии`,
    );
  };

  if (!u) {
    go("main");
    return null;
  }
  const meta = TOPICS.find((t) => t.id === u.topic) || {};
  const grad = Array.isArray(u.gradient) ? u.gradient : [C.warm, C.cool];
  const reviewTags = Array.isArray(u.reviewTags) ? u.reviewTags : [];
  const interests = Array.isArray(u.interests) ? u.interests : [];
  const sim = Math.round(
    interestSimilarity(me.interests || [], interests) * 100,
  );
  const compat =
    typeof u.score === "number" ? compatibilityPercent(u.score) : sim;
  // Глубина профиля: совместимость по ответам (Duolicious-style) + бленд с интересами.
  const interest01 = interestSimilarity(me.interests || [], interests);
  const answerCompat = answerCompatibility(me.answers, u.answers);
  const overall = combinedCompatibility(interest01, answerCompat);
  const reasons = matchReasons(me, u, {});
  const openers = icebreakers(me, u, { count: 2 });
  const detailTextStyle = { color: C.text2 };
  const hintTextStyle = { color: C.muted };

  // Мультифото с гейтом: первые 3 видны всем, остальные — по подписке.
  // Полный доступ открывает всё. UX-мягко: не душим (показываем 3).
  const uPhotos = Array.isArray(u.photos) ? u.photos : u.photo ? [u.photo] : [];
  const gallery = visiblePhotos(uPhotos, {
    viewerHasAccess: !!me.hasFullAccess,
    isOwner: false,
  });
  const lockTileStyle = {
    backgroundColor: C.card,
    border: `1px solid ${C.hairline}`,
    color: C.text2,
  };

  const act = async (action) => {
    const isMatch = await swipe(u, action);
    if (isMatch) {
      setMatched(true);
    } else {
      go("main");
    }
  };

  if (matched) {
    const contact = telegramContact(u);
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-8 text-center relative">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(80% 50% at 50% 40%, rgba(255,77,109,.18), transparent 70%)",
          }}
        />
        <div className="relative flex items-center -space-x-4 mb-6">
          <Avatar name={me.name} size={88} gradient={[C.warm, C.warning]} />
          <Avatar name={u.name} size={88} gradient={grad} />
        </div>
        <h1
          className="relative font-manrope font-bold text-[30px]"
          style={{ color: C.text }}
        >
          Взаимная симпатия! 🎉
        </h1>
        <p
          className="relative font-manrope text-[15px] mt-2 mb-8"
          style={{ color: C.text2 }}
        >
          Вы с {u.name} понравились друг другу. Напиши первым — это всегда
          ценят.
        </p>
        <ContactCard contact={contact} name={u.name} />
        <button
          onClick={() => {
            setTab("matches");
            go("main");
          }}
          className="relative w-full h-[52px] rounded-[14px] font-manrope font-semibold text-[15px]"
          style={{ backgroundColor: C.like, color: "#fff" }}
        >
          Написать сообщение
        </button>
        <button
          onClick={() => go("main")}
          className="relative font-manrope text-[14px] mt-4 font-medium"
          style={{ color: C.muted }}
        >
          Вернуться на карту
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      <Header
        title="Анкета"
        onBack={() => go("main")}
        right={
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                block(u.id);
                go("main");
              }}
              className="px-3 h-9 rounded-full font-manrope text-[13px] font-semibold active:scale-95 transition-transform"
              style={blockBtnStyle}
            >
              Блок
            </button>
            <ReportButton
              onReport={() => {
                report(u.id, "профиль");
                go("main");
              }}
            />
          </div>
        }
      />
      <div className="flex-1 overflow-y-auto px-5 pb-4">
        {/* галерея фото (если есть несколько): первые 3 бесплатно, остальные под замком */}
        {gallery.total > 1 && (
          <div className="mb-3 grid grid-cols-3 gap-2">
            {gallery.visible.map((src, i) => (
              <img
                key={i}
                src={src}
                alt={`фото ${i + 1}`}
                className="w-full aspect-square object-cover rounded-[14px]"
              />
            ))}
            {gallery.gated && (
              <button
                onClick={() => go("paywall")}
                className="w-full aspect-square rounded-[14px] flex flex-col items-center justify-center active:scale-95 transition-transform"
                style={lockTileStyle}
              >
                <Lock size={22} />
                <span className="font-manrope text-[12px] font-semibold mt-1">
                  +{gallery.lockedCount}
                </span>
                <span className="font-manrope text-[10px] mt-0.5">
                  по подписке
                </span>
              </button>
            )}
          </div>
        )}
        {/* фото-карточка */}
        <div
          className="rounded-[20px] overflow-hidden relative h-[300px] flex items-end"
          style={{
            background: `linear-gradient(160deg, ${grad[0]}, ${grad[1]})`,
          }}
        >
          <span
            className="absolute top-3 left-3 px-2.5 py-1 rounded-full font-manrope text-[12px] font-bold"
            style={{
              backgroundColor: "rgba(10,12,18,.5)",
              color: "#fff",
              backdropFilter: "blur(8px)",
              WebkitBackdropFilter: "blur(8px)",
            }}
          >
            {meta.name}
          </span>
          <span
            className="text-[120px] font-manrope font-bold opacity-30 absolute top-6 right-6"
            style={{ color: "#0A0C12" }}
          >
            {u.name.charAt(0)}
          </span>
          <div
            className="relative w-full p-4"
            style={{
              background: "linear-gradient(transparent, rgba(10,12,18,.85))",
            }}
          >
            <div className="flex items-center gap-2">
              <h1
                className="font-manrope font-bold text-[26px]"
                style={{ color: "#fff" }}
              >
                {u.name}, {u.age}
              </h1>
              <TrustBadge level={u.trustLevel} />
            </div>
            <p
              className="flex items-center gap-1 font-manrope text-[13px] mt-1"
              style={{ color: "rgba(255,255,255,.85)" }}
            >
              <MapPin size={13} /> {formatZone(u.distance)} • зона, не точка
            </p>
          </div>
        </div>

        {/* Реальный статус присутствия (по последней активности) */}
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <span
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full font-manrope text-[13px] font-medium"
            style={liveChipStyle}
          >
            <PresencePulse online={liveOnline} />
            <span>
              {liveOnline
                ? "В сети"
                : lastSeenLabel
                  ? `Был(а) ${lastSeenLabel}`
                  : "Не в сети"}
            </span>
          </span>
        </div>

        {/* Стикеры как в Zenly: тап → вибрация + анимация роста/взлёта */}
        <div className="mt-3">
          <StickerReaction onSend={onSticker} title="Попробуй стикер" />
        </div>

        {u.bio ? (
          <Block title="О себе">
            <p
              className="font-manrope text-[15px] leading-relaxed"
              style={detailTextStyle}
            >
              {u.bio}
            </p>
          </Block>
        ) : null}

        <Block title="Что на душе">
          <p
            className="font-manrope text-[15px] leading-relaxed"
            style={{ color: C.text }}
          >
            «{u.status}»
          </p>
        </Block>

        <Block title={`Интересы • совпадение ${sim}%`}>
          <div className="flex flex-wrap gap-2">
            {interests.map((t) => {
              const shared = (me.interests || []).includes(t);
              return (
                <span
                  key={t}
                  className="px-3 py-1.5 rounded-full font-manrope text-[13px] font-medium"
                  style={{
                    backgroundColor: shared
                      ? "rgba(52,226,192,.14)"
                      : C.surface,
                    color: shared ? C.cool : C.text2,
                    border: `1px solid ${shared ? C.cool : C.hairline}`,
                  }}
                >
                  {shared ? "★ " : ""}
                  {t}
                </span>
              );
            })}
          </div>
        </Block>

        {reasons.length > 0 && (
          <Block title={`Почему вы подходите • ${overall.percent}%`}>
            <ul className="flex flex-col gap-1.5">
              {reasons.map((r) => (
                <li
                  key={r}
                  className="flex items-center gap-2 font-manrope text-[14px]"
                  style={detailTextStyle}
                >
                  <Sparkles size={13} color={C.cool} /> {r}
                </li>
              ))}
            </ul>
            {openers.length > 0 && (
              <p
                className="font-manrope text-[12px] mt-2.5"
                style={hintTextStyle}
              >
                Идея для старта: «{openers[0]}»
              </p>
            )}
          </Block>
        )}

        {answerCompat.answered > 0 && (
          <Block title={`Совместимость по ответам • ${answerCompat.percent}%`}>
            <div className="flex flex-col gap-2">
              {answerCompat.agree.map((a) => (
                <p
                  key={a.id}
                  className="font-manrope text-[14px]"
                  style={detailTextStyle}
                >
                  ✓ <b>{a.text}</b> — оба: «{a.choice}»
                </p>
              ))}
              {answerCompat.differ.map((d) => (
                <p
                  key={d.id}
                  className="font-manrope text-[14px]"
                  style={hintTextStyle}
                >
                  • {d.text}: ты «{d.mine}», {u.name} «{d.theirs}»
                </p>
              ))}
            </div>
          </Block>
        )}

        {reviewTags.length > 0 && (
          <Block title="Репутация">
            <div className="flex flex-wrap gap-2">
              {reviewTags.map((t) => (
                <span
                  key={t}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-full font-manrope text-[13px] font-medium"
                  style={{
                    backgroundColor: "rgba(255,106,61,.12)",
                    color: C.warm,
                  }}
                >
                  <Sparkles size={12} /> {t}
                </span>
              ))}
            </div>
            <p
              className="font-manrope text-[12px] mt-2"
              style={{ color: C.muted }}
            >
              Только положительные отзывы после встреч.
            </p>
          </Block>
        )}
      </div>

      {/* like / skip */}
      <div className="flex items-center justify-center gap-5 p-5">
        <button
          onClick={() => act("skip")}
          aria-label="Пропустить"
          className="w-16 h-16 rounded-full flex items-center justify-center active:scale-95 transition-transform"
          style={{ backgroundColor: C.card, border: `1px solid ${C.hairline}` }}
        >
          <X size={28} color={C.text2} />
        </button>
        <button
          onClick={() => act("like")}
          aria-label="Отправить симпатию"
          className="w-20 h-20 rounded-full flex items-center justify-center active:scale-95 transition-transform"
          style={{
            backgroundColor: C.like,
            boxShadow: "0 8px 24px rgba(255,77,109,.4)",
          }}
        >
          <Heart size={34} color="#fff" fill="#fff" />
        </button>
      </div>

      <Toast text={toast} onDone={() => setToast("")} />
    </div>
  );
}

function ContactCard({ contact, name }) {
  return (
    <div
      className="relative w-full mb-4 p-3 rounded-[16px]"
      style={{ backgroundColor: C.card, border: `1px solid ${C.hairline}` }}
    >
      <p className="font-manrope text-[12px]" style={{ color: C.text2 }}>
        Контакт открылся после взаимной симпатии
      </p>
      {contact.available ? (
        <a
          href={contact.url}
          target="_blank"
          rel="noreferrer"
          className="font-manrope font-semibold text-[15px] mt-1 block"
          style={{ color: C.cool }}
        >
          Telegram {name}: {contact.label}
        </a>
      ) : (
        <p className="font-manrope font-semibold text-[15px] mt-1" style={{ color: C.text }}>
          {contact.label} — можно спросить в чате.
        </p>
      )}
    </div>
  );
}

function Block({ title, children }) {
  return (
    <div className="mt-5">
      <h3
        className="font-manrope font-semibold text-[13px] uppercase tracking-wide mb-2.5"
        style={{ color: C.muted }}
      >
        {title}
      </h3>
      {children}
    </div>
  );
}
