import { useState } from "react";
import { useApp } from "../../lib/store";
import { C, INTEREST_TAGS } from "../../lib/theme";
import { Btn, Tag, ProgressBar, Header } from "../ui";
import { Camera, Check, Loader2 } from "lucide-react";
import useUpload from "@/utils/useUpload";
import { moderatePhoto, moderateText } from "../../lib/moderation";
import WomenFreeCelebration from "./WomenFreeCelebration";
import { QUESTION_BANK } from "../../lib/compatibility";

const OVER18_STYLE = { color: C.text2 };
const GENDERS = [
  { id: "f", label: "Девушка" },
  { id: "m", label: "Парень" },
  { id: "other", label: "Другое" },
];
const GENDER_LABEL_STYLE = { color: C.text2 };
const WOMEN_FREE_HINT_STYLE = { color: C.warm };
const QHINT_STYLE = { color: C.text2 };
const QTEXT_STYLE = { color: C.text };
const LOCAL_DEMO_PHOTO_STATUS = "local-demo";
function qOptStyle(active) {
  return {
    backgroundColor: active ? "rgba(52,226,192,.14)" : C.surface,
    color: active ? C.cool : C.text2,
    border: `1px solid ${active ? C.cool : C.hairline}`,
  };
}

export default function Anketa() {
  const { me, saveProfile, go } = useApp();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(me.name || "");
  const [age, setAge] = useState(me.age || 23);
  const [interests, setInterests] = useState(me.interests || []);
  const [bio, setBio] = useState(me.bio || "");
  const [telegramUsername, setTelegramUsername] = useState(
    me.telegramUsername || "",
  );
  const [status, setStatus] = useState(me.status || "");
  const [statusErr, setStatusErr] = useState(null);
  const [photo, setPhoto] = useState(me.photo);
  const [photoStatus, setPhotoStatus] = useState(me.photoStatus || "none");
  const [busy, setBusy] = useState(false);
  const [over18, setOver18] = useState(!!me.name);
  const [gender, setGender] = useState(me.gender || null);
  const [showCeleb, setShowCeleb] = useState(false);
  const [answers, setAnswers] = useState(me.answers || {});
  const [upload] = useUpload();
  const canBypassPhotoForLocalDemo =
    import.meta.env.DEV && step === 2 && !photo && photoStatus !== "approved";

  const genderBtnStyle = (on) => ({
    backgroundColor: on ? C.warm : C.surface,
    color: on ? "#fff" : C.text,
    border: `1px solid ${on ? C.warm : C.hairline}`,
  });

  const toggleInterest = (t) =>
    setInterests((cur) =>
      cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t],
    );

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setPhotoStatus("pending");
    try {
      const { url, error } = await upload({ file });
      if (error) throw new Error(error);
      // Гейт модерации ДО публикации
      const mod = await moderatePhoto(url);
      if (mod.allowed) {
        setPhoto(url);
        setPhotoStatus("approved");
      } else {
        setPhoto(url);
        setPhotoStatus(mod.status); // pending | rejected
      }
    } catch (err) {
      console.error(err);
      setPhotoStatus("none");
    } finally {
      setBusy(false);
    }
  };

  const pickAnswer = (qid, choice) => {
    setAnswers((prev) => ({
      ...prev,
      [qid]: {
        choice,
        importance: (prev[qid] && prev[qid].importance) || "somewhat",
      },
    }));
  };

  const next = async () => {
    if (step === 4) {
      await saveProfile({
        name,
        age: Number(age),
        gender,
        interests,
        bio,
        telegramUsername,
        interests_done: true,
        status,
        photo,
        photos: photo ? [photo] : [],
        photoStatus,
        answers,
        lastActive: Date.now(),
      });
      if (gender === "f") {
        setShowCeleb(true);
        return;
      }
      go("main");
      return;
    }
    if (step === 3) {
      // Проверяем текст статуса перед сохранением
      setStatusErr(null);
      if (status.trim()) {
        setBusy(true);
        const mod = await moderateText(status);
        setBusy(false);
        if (!mod.allowed && mod.status === "rejected") {
          setStatusErr(mod.reason);
          return;
        }
      }
      // И описание профиля (bio) — тот же гейт модерации
      if (bio.trim()) {
        setBusy(true);
        const modBio = await moderateText(bio);
        setBusy(false);
        if (!modBio.allowed && modBio.status === "rejected") {
          setStatusErr(modBio.reason);
          return;
        }
      }
      // После модерации текста — переход к вопросам совместимости (финальный шаг).
      setStep(4);
      return;
    }
    setStep(step + 1);
  };

  const canNext =
    (step === 0 && name.trim().length >= 2 && Number(age) >= 18 && over18) ||
    (step === 1 && interests.length >= 3) ||
    (step === 2 &&
      (photoStatus === "approved" ||
        (import.meta.env.DEV && photoStatus === LOCAL_DEMO_PHOTO_STATUS))) ||
    step === 3 ||
    step === 4;

  const titles = [
    "Расскажи о себе",
    "Твои интересы",
    "Одно фото",
    "Что у тебя на душе?",
    "Вопросы совместимости",
  ];

  if (showCeleb) {
    return <WomenFreeCelebration name={name} onDone={() => go("main")} />;
  }

  return (
    <div className="flex-1 flex flex-col">
      <Header
        title="Анкета"
        onBack={step === 0 ? () => go("location") : () => setStep(step - 1)}
      />
      <div className="px-5 pb-2">
        <ProgressBar value={((step + 1) / 5) * 100} />
        <p className="font-manrope text-[12px] mt-2" style={{ color: C.muted }}>
          Шаг {step + 1} из 5
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pt-4">
        <h2
          className="font-manrope font-bold text-[24px] mb-5"
          style={{ color: C.text }}
        >
          {titles[step]}
        </h2>

        {step === 0 && (
          <div className="flex flex-col gap-4">
            <Field label="Имя">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например, Аня"
                className="w-full h-[52px] px-4 rounded-[14px] font-manrope text-[15px] outline-none"
                style={{
                  backgroundColor: C.surface,
                  color: C.text,
                  border: `1px solid ${C.hairline}`,
                }}
              />
            </Field>
            <Field label={`Возраст: ${age}`}>
              <input
                type="range"
                min={18}
                max={45}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full"
                style={{ accentColor: C.warm }}
              />
              <p
                className="font-manrope text-[12px] mt-1"
                style={{ color: C.muted }}
              >
                Только 18+
              </p>
            </Field>
            <div>
              <label
                className="font-manrope text-[13px] font-semibold block mb-2"
                style={GENDER_LABEL_STYLE}
              >
                Пол
              </label>
              <div className="flex gap-2">
                {GENDERS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGender(g.id)}
                    className="flex-1 h-[44px] rounded-[12px] font-manrope text-[13px] font-semibold active:scale-95 transition-transform"
                    style={genderBtnStyle(gender === g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              {gender === "f" && (
                <p
                  className="font-manrope text-[12px] mt-2"
                  style={WOMEN_FREE_HINT_STYLE}
                >
                  💝 После регистрации покажем персональный подарок
                </p>
              )}
            </div>
            <label className="flex items-center gap-2.5 mt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={over18}
                onChange={(e) => setOver18(e.target.checked)}
                className="w-[18px] h-[18px]"
              />
              <span className="font-manrope text-[13px]" style={OVER18_STYLE}>
                Подтверждаю, что мне есть 18 лет
              </span>
            </label>
            <Field label="О себе (по желанию)">
              <textarea
                value={bio}
                maxLength={300}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Пара слов о себе: чем живёшь, что ищешь"
                rows={3}
                className="w-full p-4 rounded-[14px] font-manrope text-[15px] outline-none resize-none"
                style={{
                  backgroundColor: C.surface,
                  color: C.text,
                  border: `1px solid ${C.hairline}`,
                }}
              />
            </Field>
            <Field label="Telegram для связи после взаимной симпатии (необязательно)">
              <input
                value={telegramUsername}
                onChange={(e) => setTelegramUsername(e.target.value)}
                placeholder="@username"
                className="w-full h-[52px] px-4 rounded-[14px] font-manrope text-[15px] outline-none"
                style={{
                  backgroundColor: C.surface,
                  color: C.text,
                  border: `1px solid ${C.hairline}`,
                }}
              />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div>
            <p
              className="font-manrope text-[14px] mb-4"
              style={{ color: C.text2 }}
            >
              Выбери минимум 3 — по ним подберём людей.
            </p>
            <div className="flex flex-wrap gap-2.5">
              {INTEREST_TAGS.map((t) => (
                <Tag
                  key={t}
                  selected={interests.includes(t)}
                  onClick={() => toggleInterest(t)}
                >
                  {t}
                </Tag>
              ))}
            </div>
            <p
              className="font-manrope text-[13px] mt-4"
              style={{ color: interests.length >= 3 ? C.cool : C.muted }}
            >
              Выбрано: {interests.length}{" "}
              {interests.length < 3
                ? `— нужно ещё ${3 - interests.length}`
                : "✓ можно дальше"}
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col items-center">
            <label className="relative cursor-pointer">
              <div
                className="w-44 h-44 rounded-[28px] flex flex-col items-center justify-center overflow-hidden"
                style={{
                  backgroundColor: C.card,
                  border: `1.5px dashed ${C.hairline}`,
                }}
              >
                {photo ? (
                  <img
                    src={photo}
                    alt="фото профиля"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <Camera size={36} color={C.text2} />
                    <span
                      className="font-manrope text-[13px] mt-2"
                      style={{ color: C.text2 }}
                    >
                      Добавить фото
                    </span>
                  </>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={pickPhoto}
              />
            </label>
            <div className="mt-4 h-6">
              {busy && (
                <span
                  className="flex items-center gap-2 font-manrope text-[13px]"
                  style={{ color: C.warning }}
                >
                  <Loader2 size={14} className="animate-spin" /> Проверяем фото…
                </span>
              )}
              {!busy && photoStatus === "approved" && (
                <span
                  className="flex items-center gap-1 font-manrope text-[13px]"
                  style={{ color: C.cool }}
                >
                  <Check size={14} /> Фото одобрено
                </span>
              )}
              {!busy && photoStatus === LOCAL_DEMO_PHOTO_STATUS && (
                <span
                  className="flex items-center gap-1 font-manrope text-[13px]"
                  style={{ color: C.cool }}
                >
                  <Check size={14} /> Фото пропущено в локальном демо
                </span>
              )}
              {!busy && photoStatus === "rejected" && (
                <span
                  className="font-manrope text-[13px]"
                  style={{ color: C.like }}
                >
                  Фото отклонено модерацией
                </span>
              )}
              {!busy && photoStatus === "pending" && (
                <span
                  className="font-manrope text-[13px]"
                  style={{ color: C.warning }}
                >
                  Фото на ручной проверке
                </span>
              )}
            </div>
            <p
              className="font-manrope text-[12px] text-center mt-2 px-6"
              style={{ color: C.muted }}
            >
              Каждое фото проходит модерацию до публикации.
            </p>
            {canBypassPhotoForLocalDemo && (
              <button
                type="button"
                onClick={() => setPhotoStatus(LOCAL_DEMO_PHOTO_STATUS)}
                className="mt-5 px-4 py-2 rounded-[12px] font-manrope text-[13px] font-semibold active:scale-95 transition-transform"
                style={{
                  backgroundColor: C.surface,
                  color: C.cool,
                  border: `1px solid ${C.hairline}`,
                }}
              >
                Пропустить фото в локальном демо
              </button>
            )}
          </div>
        )}

        {step === 3 && (
          <div>
            <textarea
              value={status}
              maxLength={120}
              onChange={(e) => {
                setStatus(e.target.value);
                setStatusErr(null);
              }}
              placeholder="готов(а) прогуляться у Патриков, ищу компанию ☕"
              rows={4}
              className="w-full p-4 rounded-[14px] font-manrope text-[15px] outline-none resize-none"
              style={{
                backgroundColor: C.surface,
                color: C.text,
                border: `1px solid ${statusErr ? C.like : C.hairline}`,
              }}
            />
            <div className="flex justify-between mt-1.5">
              <span
                className="font-manrope text-[12px]"
                style={{ color: statusErr ? C.like : C.muted }}
              >
                {statusErr || "Коротко — что хочешь сейчас"}
              </span>
              <span
                className="font-manrope text-[12px]"
                style={{ color: C.muted }}
              >
                {status.length}/120
              </span>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-4">
            <p className="font-manrope text-[14px]" style={QHINT_STYLE}>
              Ответь на пару вопросов — подберём людей по ценностям, а не только
              по тегам. Можно пропустить.
            </p>
            {QUESTION_BANK.map((q) => (
              <div key={q.id}>
                <p
                  className="font-manrope text-[14px] font-semibold mb-2"
                  style={QTEXT_STYLE}
                >
                  {q.text}
                </p>
                <div className="flex flex-wrap gap-2">
                  {q.options.map((opt) => {
                    const active =
                      answers[q.id] && answers[q.id].choice === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => pickAnswer(q.id, opt)}
                        className="px-3 py-2 rounded-[12px] font-manrope text-[13px] font-medium active:scale-95 transition-transform"
                        style={qOptStyle(active)}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-5">
        <Btn full variant="primary" onClick={next} disabled={!canNext || busy}>
          {busy
            ? "Секунду…"
            : step === 4
              ? "Готово, на карту!"
              : step === 3
                ? "Дальше — пара вопросов"
                : "Дальше"}
        </Btn>
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label
        className="font-manrope text-[13px] font-semibold block mb-2"
        style={{ color: C.text2 }}
      >
        {label}
      </label>
      {children}
    </div>
  );
}
