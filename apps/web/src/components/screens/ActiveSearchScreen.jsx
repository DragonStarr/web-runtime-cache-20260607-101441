// Экран «Активный поиск» — UI поверх lib/activeSearch.js + /api/active-search.
// REFERENCE (июнь 2026): minglr (real people nearby + mood), таксишный request-broadcast
// (Curb), Social Discovery (routes/events). Гео — зоной (formatZone), не точкой.
import { useEffect, useState } from "react";
import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { api } from "../../lib/api";
import { Header, Btn } from "../ui";
import RadarPulse from "./RadarPulse";
import { ACTIVE_TOPICS, canStartSearch, softenText } from "../../lib/activeSearch";
import { ageFilterBounds, defaultAgeFilter } from "../../lib/features";
import { Radar, Send, Inbox, Bell, Check } from "lucide-react";

const GENDER_FILTERS = [
  { id: "f", label: "Девушки" },
  { id: "m", label: "Парни" },
  { id: "other", label: "Другие" },
];

export default function ActiveSearchScreen({ embedded = false }) {
  const { go, me, setActiveTopics, openCandidate } = useApp();
  const initialAge = defaultAgeFilter(me.age);
  const ageBounds = ageFilterBounds();
  const [topic, setTopic] = useState(ACTIVE_TOPICS[0].id);
  const [text, setText] = useState("");
  const [genders, setGenders] = useState([]);
  const [ageMin, setAgeMin] = useState(initialAge.ageMin);
  const [ageMax, setAgeMax] = useState(initialAge.ageMax);
  const [radiusM, setRadiusM] = useState(3000);
  const [subs, setSubs] = useState(Array.isArray(me.activeTopics) ? me.activeTopics : []);
  const [inbox, setInbox] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [started, setStarted] = useState(false);

  const gate = canStartSearch(me);

  const loadInbox = () => {
    api
      .getActiveSearch()
      .then((r) => {
        if (r && Array.isArray(r.items)) setInbox(r.items);
      })
      .catch(() => {
        if (import.meta.env.DEV && subs.length > 0) {
          setInbox([
            {
              id: "local_active_demo",
              initiatorId: "u2",
              topic: subs[0],
              notification: {
                title: "☕ Маша рядом",
                body: "ищет компанию на кофе — откликнись",
              },
            },
          ]);
        }
      });
  };

  useEffect(() => {
    loadInbox();
    const id = setInterval(loadInbox, 20000);
    return () => clearInterval(id);
  }, []);

  const toggleGender = (g) =>
    setGenders((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));

  const toggleSub = (id) => {
    const next = subs.includes(id) ? subs.filter((x) => x !== id) : [...subs, id];
    setSubs(next);
    setActiveTopics(next);
    api.subscribeActiveSearch(next).catch(() => {});
  };

  const start = async () => {
    if (!gate.ok) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.startActiveSearch({
        topic,
        text,
        audience: { genders, radiusM, ageMin, ageMax },
      });
      if (r && r.ok) {
        setStarted(true);
        setMsg({ ok: true, text: "Поиск запущен! Люди рядом получат уведомление. Активен 2 часа." });
      } else {
        setMsg({ ok: false, text: (r && r.error) || "Не удалось запустить" });
      }
    } catch (e) {
      if (import.meta.env.DEV) {
        setStarted(true);
        setMsg({
          ok: true,
          text: "Локальный режим: поиск запущен без базы, чтобы сценарий можно было проверить сейчас.",
        });
      } else {
        setMsg({ ok: false, text: "Сеть недоступна. Попробуй позже." });
      }
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    try {
      await api.stopActiveSearch();
    } catch (e) {
      void e;
    }
    setStarted(false);
    setMsg({ ok: true, text: "Поиск остановлен." });
  };

  const respond = async (it) => {
    try {
      const r = await api.respondActiveSearch(it.initiatorId);
      if (r && r.openWith) {
        openCandidate({ id: r.openWith, name: (it.notification && it.notification.title) || "Рядом" });
        return;
      }
    } catch (e) {
      void e;
    }
    setMsg({ ok: true, text: "Отклик отправлен." });
  };

  const titleStyle = { color: C.text };
  const subStyle = { color: C.text2 };
  const mutedStyle = { color: C.muted };
  const surfaceStyle = { backgroundColor: C.surface, border: "1px solid " + C.hairline };
  const cardStyle = { backgroundColor: C.card, border: "1px solid " + C.hairline };
  const inputStyle = { backgroundColor: C.surface, color: C.text, border: "1px solid " + C.hairline };
  const heroIconStyle = { backgroundColor: "color-mix(in srgb, var(--c-cool) 16%, transparent)", color: C.cool };
  const okMsgStyle = { color: C.cool };
  const errMsgStyle = { color: C.like };
  const gateStyle = { backgroundColor: "color-mix(in srgb, var(--c-warning) 14%, transparent)", color: C.text, border: "1px solid " + C.hairline };

  const topicBtn = (active) =>
    active
      ? { backgroundColor: C.cool, color: "#06231D", border: "1px solid transparent" }
      : { backgroundColor: C.surface, color: C.text2, border: "1px solid " + C.hairline };
  const genderBtn = (active) =>
    active
      ? { backgroundColor: C.warm, color: "#0A0C12", border: "1px solid transparent" }
      : { backgroundColor: C.surface, color: C.text2, border: "1px solid " + C.hairline };

  return (
    <div className="flex-1 overflow-y-auto">
      {!embedded && <Header title="Активный поиск" onBack={() => go("main")} />}
      <div className={`px-5 pb-10 ${embedded ? "pt-4" : ""}`}>
        <div className="flex flex-col items-center text-center pt-2 pb-4">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3" style={heroIconStyle}>
            <Radar size={30} />
          </div>
          <h2 className="font-manrope font-bold text-[20px]" style={titleStyle}>Кто рядом — прямо сейчас</h2>
          <p className="font-manrope text-[14px] mt-1.5 leading-relaxed" style={subStyle}>
            Выбери занятие и пригласи людей рядом. Те, кто включил эту тему, получат уведомление с зоной (не точкой).
          </p>
        </div>

        {!gate.ok && (
          <div className="rounded-[16px] p-3.5 mb-4 font-manrope text-[13px]" style={gateStyle}>
            {gate.reason}.{" "}
            <button onClick={() => go("anketa")} className="font-semibold underline">
              Заполнить профиль
            </button>
          </div>
        )}

        <p className="font-manrope text-[13px] font-semibold mb-2" style={titleStyle}>Чем займёмся</p>
        <div className="flex flex-wrap gap-2 mb-4">
          {ACTIVE_TOPICS.map((t) => (
            <button key={t.id} onClick={() => setTopic(t.id)} className="h-9 px-3.5 rounded-full font-manrope text-[13px] font-semibold active:scale-95 transition-transform" style={topicBtn(topic === t.id)}>
              {t.emoji} {t.label}
            </button>
          ))}
        </div>

        <textarea
          value={text}
          maxLength={140}
          onChange={(e) => setText(e.target.value)}
          placeholder="Пара слов: где и когда удобно встретиться"
          rows={2}
          className="w-full p-3.5 rounded-[14px] font-manrope text-[15px] outline-none resize-none"
          style={inputStyle}
        />
        <p className="font-manrope text-[11px] mt-1" style={mutedStyle}>
          Текст смягчается автоматически. Превью: «{softenText(text) || "…"}»
        </p>

        <p className="font-manrope text-[13px] font-semibold mt-4 mb-2" style={titleStyle}>Кого позвать</p>
        <div className="flex gap-2 mb-3">
          {GENDER_FILTERS.map((g) => (
            <button key={g.id} onClick={() => toggleGender(g.id)} className="flex-1 h-[44px] rounded-[12px] font-manrope text-[13px] font-semibold active:scale-95 transition-transform" style={genderBtn(genders.includes(g.id))}>
              {g.label}
            </button>
          ))}
        </div>
        <p className="font-manrope text-[12px] mb-1" style={subStyle}>Радиус: {(radiusM / 1000).toFixed(1)} км</p>
        <input type="range" min={300} max={15000} step={100} value={radiusM} onChange={(e) => setRadiusM(Number(e.target.value))} className="w-full mb-4" />

        <p className="font-manrope text-[12px] mb-1" style={subStyle}>
          Возраст: {ageMin}–{ageMax}
        </p>
        <div className="grid grid-cols-2 gap-3 mb-4">
          <label className="font-manrope text-[11px]" style={mutedStyle}>
            От {ageMin}
            <input
              type="range"
              min={ageBounds.floor}
              max={ageBounds.ceil}
              value={ageMin}
              onChange={(e) => {
                const next = Math.min(Number(e.target.value), ageMax);
                setAgeMin(next);
              }}
              className="w-full mt-1"
              aria-label="Минимальный возраст"
            />
          </label>
          <label className="font-manrope text-[11px]" style={mutedStyle}>
            До {ageMax}
            <input
              type="range"
              min={ageBounds.floor}
              max={ageBounds.ceil}
              value={ageMax}
              onChange={(e) => {
                const next = Math.max(Number(e.target.value), ageMin);
                setAgeMax(next);
              }}
              className="w-full mt-1"
              aria-label="Максимальный возраст"
            />
          </label>
        </div>

        {msg && (
          <p className="font-manrope text-[13px] mb-3" style={msg.ok ? okMsgStyle : errMsgStyle}>{msg.text}</p>
        )}

        {!started ? (
          <Btn full variant="cool" onClick={start} disabled={!gate.ok || busy}>
            <Send size={18} /> {busy ? "Запускаю…" : "Запустить поиск"}
          </Btn>
        ) : (
          <div>
            <RadarPulse
              label="Предлагаем тебя людям рядом…"
              sub="Активно 2 часа · можешь остановить в любой момент"
            />
            <Btn full variant="ghost" onClick={stop}>Остановить поиск</Btn>
          </div>
        )}

        <div className="rounded-[20px] p-4 mt-5" style={cardStyle}>
          <div className="flex items-center gap-2 mb-1">
            <Bell size={16} color={C.warm} />
            <p className="font-manrope font-semibold text-[14px]" style={titleStyle}>Уведомлять меня по темам</p>
          </div>
          <p className="font-manrope text-[12px] mb-3" style={subStyle}>
            Получай приглашение, когда кто-то рядом запускает поиск по выбранным темам.
          </p>
          <div className="flex flex-wrap gap-2">
            {ACTIVE_TOPICS.map((t) => (
              <button key={t.id} onClick={() => toggleSub(t.id)} className="h-9 px-3.5 rounded-full font-manrope text-[13px] font-semibold active:scale-95 transition-transform flex items-center gap-1" style={topicBtn(subs.includes(t.id))}>
                {subs.includes(t.id) ? <Check size={13} strokeWidth={3} /> : null} {t.emoji} {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 mt-6 mb-2">
          <Inbox size={16} color={C.cool} />
          <p className="font-manrope font-semibold text-[15px]" style={titleStyle}>Входящие рядом</p>
        </div>
        {inbox.length === 0 ? (
          <p className="font-manrope text-[13px]" style={mutedStyle}>
            Пока тихо. Включи темы выше — и тут появятся приглашения от людей рядом.
          </p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {inbox.map((it) => (
              <div key={it.id} className="rounded-[16px] p-3.5 flex items-center gap-3" style={surfaceStyle}>
                <div className="flex-1 min-w-0">
                  <p className="font-manrope font-semibold text-[14px] truncate" style={titleStyle}>{it.notification && it.notification.title}</p>
                  <p className="font-manrope text-[12.5px] truncate" style={subStyle}>{it.notification && it.notification.body}</p>
                </div>
                <button onClick={() => respond(it)} className="shrink-0 px-4 h-9 rounded-full font-manrope text-[13px] font-semibold active:scale-95 transition-transform" style={genderBtn(true)}>
                  Откликнуться
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
