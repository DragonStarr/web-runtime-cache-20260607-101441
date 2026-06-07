import { useEffect, useState } from "react";
import { useApp } from "../../lib/store";
import { C, TRUST_LABELS } from "../../lib/theme";
import { Avatar, TrustBadge, Btn } from "../ui";
import { profileCompleteness, nextProfileTip } from "../../lib/profileMeter";
import { parseMuteInput } from "../../lib/mute";
import {
  EyeOff,
  Eye,
  Users,
  ShieldCheck,
  Crown,
  ChevronRight,
  LogOut,
  Sun,
  Moon,
  BellOff,
  VolumeX,
} from "lucide-react";

export default function Settings() {
  const {
    geo,
    setGhost,
    setWhoCanSee,
    go,
    me: m,
    theme,
    toggleTheme,
    reportsQueue,
    loadReports,
    resolveReports,
    banUser,
    unbanUser,
    adminBans,
    isAdmin,
    autoBanThreshold,
    mutedWords,
    setMutedWords,
    quietHours,
    setQuietHours,
  } = useApp();

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const modRowStyle = { borderTop: "1px solid " + C.hairline };
  const modTitleStyle = { color: C.text };
  const modSubStyle = { color: C.text2 };
  const modBtnStyle = { color: C.cool, border: "1px solid " + C.hairline };
  const banBtnStyle = { color: C.warning, border: "1px solid " + C.warning };
  const unbanBtnStyle = { color: C.cool, border: "1px solid " + C.hairline };
  const threshold = autoBanThreshold || 5;

  // Заполненность анкеты (profileMeter): подсказывает, что добавить.
  const meter = profileCompleteness(m);
  const tip = nextProfileTip(m);
  const meterCardStyle = {
    backgroundColor: C.surface,
    border: "1px solid " + C.hairline,
  };
  const meterTrackStyle = { backgroundColor: C.hairline };
  const meterFillStyle = {
    width: meter.percent + "%",
    backgroundColor: C.cool,
  };
  const meterTitleStyle = { color: C.text };
  const meterSubStyle = { color: C.text2 };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="px-5 pt-4 pb-2">
        <h1
          className="font-manrope font-bold text-[28px]"
          style={{ color: C.text }}
        >
          Профиль
        </h1>
      </div>

      {/* карточка профиля */}
      <div
        className="mx-5 p-4 rounded-[20px] flex items-center gap-4"
        style={{ backgroundColor: C.card, border: `1px solid ${C.hairline}` }}
      >
        {m.photo ? (
          <img
            src={m.photo}
            alt="я"
            className="w-16 h-16 rounded-full object-cover"
          />
        ) : (
          <Avatar
            name={m.name || "Я"}
            size={64}
            gradient={[C.warm, C.warning]}
          />
        )}
        <div className="flex-1 min-w-0">
          <p
            className="font-manrope font-bold text-[18px]"
            style={{ color: C.text }}
          >
            {m.name || "Без имени"}, {m.age}
          </p>
          <div className="mt-1">
            <TrustBadge level={m.trustLevel} />
          </div>
          <p
            className="font-manrope text-[13px] mt-1 truncate"
            style={{ color: C.text2 }}
          >
            {m.status || "Статус не задан"}
          </p>
          <p
            className="font-manrope text-[12px] mt-1 truncate"
            style={{ color: m.telegramUsername ? C.cool : C.muted }}
          >
            {m.telegramUsername
              ? `Telegram: ${m.telegramUsername}`
              : "Telegram не указан"}
          </p>
        </div>
      </div>

      {/* trust level прогресс */}
      <div
        className="mx-5 mt-3 p-4 rounded-[20px]"
        style={{
          backgroundColor: C.surface,
          border: `1px solid ${C.hairline}`,
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <ShieldCheck size={18} color={C.cool} />
          <p
            className="font-manrope font-semibold text-[15px]"
            style={{ color: C.text }}
          >
            Уровень доверия
          </p>
        </div>
        <div className="flex gap-1.5 mb-2">
          {[0, 1, 2, 3, 4].map((l) => (
            <div
              key={l}
              className="flex-1 h-1.5 rounded-full"
              style={{
                backgroundColor: l <= m.trustLevel ? C.cool : C.hairline,
              }}
            />
          ))}
        </div>
        <p className="font-manrope text-[12px]" style={{ color: C.text2 }}>
          {TRUST_LABELS[m.trustLevel]} • новички премодерируются и ограничены по
          лимитам. Получай добрые отзывы — открывай больше прав.
        </p>
      </div>

      {/* заполненность анкеты (profileMeter) */}
      <div className="mx-5 mt-3 p-4 rounded-[20px]" style={meterCardStyle}>
        <div className="flex items-center justify-between mb-2">
          <p
            className="font-manrope font-semibold text-[15px]"
            style={meterTitleStyle}
          >
            Анкета заполнена
          </p>
          <span
            className="font-manrope font-bold text-[15px]"
            style={meterTitleStyle}
          >
            {meter.percent}%
          </span>
        </div>
        <div
          className="h-2 rounded-full overflow-hidden mb-2"
          style={meterTrackStyle}
        >
          <div
            className="h-full rounded-full transition-all"
            style={meterFillStyle}
          />
        </div>
        <p className="font-manrope text-[12px]" style={meterSubStyle}>
          {tip
            ? "Добавь: " + tip + " — так анкету покажут чаще."
            : "Отлично! Профиль заполнен полностью."}
        </p>
      </div>

      {/* Админ-модерация — только для админов (ADMIN_IDS); сервер гейтит 403 */}
      {isAdmin && reportsQueue && reportsQueue.length > 0 && (
        <Section title="Очередь модерации">
          {reportsQueue.map((r) => {
            // Анти-бан-бомбинг: считаем РАЗНЫХ репортёров, не всего жалоб.
            const reporters = r.reporters ?? r.n ?? 0;
            const flagged = reporters >= threshold;
            return (
              <div
                key={r.target_id}
                className="flex items-center gap-3 px-4 py-3"
                style={modRowStyle}
              >
                <div className="flex-1 min-w-0">
                  <p
                    className="font-manrope font-semibold text-[14px] truncate"
                    style={flagged ? { color: C.warning } : modTitleStyle}
                  >
                    {(r.name || r.target_id) +
                      " \u00b7 " +
                      reporters +
                      " \u0440\u0435\u043f\u043e\u0440\u0442\u0451\u0440(\u043e\u0432)" +
                      (flagged ? " \u26a0" : "")}
                  </p>
                  <p
                    className="font-manrope text-[12px] truncate"
                    style={modSubStyle}
                  >
                    {(r.reasons || []).join(", ") ||
                      "\u0431\u0435\u0437 \u043f\u0440\u0438\u0447\u0438\u043d\u044b"}
                  </p>
                </div>
                <button
                  onClick={() => banUser(r.target_id, { reason: "жалобы" })}
                  className="shrink-0 px-3 h-8 rounded-full font-manrope text-[12px] font-semibold transition-transform active:scale-90"
                  style={banBtnStyle}
                >
                  Бан
                </button>
                <button
                  onClick={() => resolveReports(r.target_id)}
                  className="shrink-0 px-3 h-8 rounded-full font-manrope text-[12px] font-semibold transition-transform active:scale-90"
                  style={modBtnStyle}
                >
                  Закрыть
                </button>
              </div>
            );
          })}
        </Section>
      )}

      {/* Список банов (админ) — возможность разбанить */}
      {isAdmin && adminBans && adminBans.length > 0 && (
        <Section title="Заблокированные">
          {adminBans.map((b) => (
            <div
              key={b.user_id}
              className="flex items-center gap-3 px-4 py-3"
              style={modRowStyle}
            >
              <div className="flex-1 min-w-0">
                <p
                  className="font-manrope font-semibold text-[14px] truncate"
                  style={modTitleStyle}
                >
                  {b.name || b.user_id}
                </p>
                <p
                  className="font-manrope text-[12px] truncate"
                  style={modSubStyle}
                >
                  {(b.reason ||
                    "\u0431\u0435\u0437 \u043f\u0440\u0438\u0447\u0438\u043d\u044b") +
                    (b.until
                      ? " \u00b7 \u0434\u043e " + String(b.until).slice(0, 10)
                      : " \u00b7 \u043d\u0430\u0432\u0441\u0435\u0433\u0434\u0430")}
                </p>
              </div>
              <button
                onClick={() => unbanUser(b.user_id)}
                className="shrink-0 px-3 h-8 rounded-full font-manrope text-[12px] font-semibold transition-transform active:scale-90"
                style={unbanBtnStyle}
              >
                Разбанить
              </button>
            </div>
          ))}
        </Section>
      )}

      {/* приватность */}
      <Section title="Приватность">
        <Row
          icon={geo.ghostMode ? EyeOff : Eye}
          title="Режим-призрак"
          subtitle="Полностью скрывает тебя на карте"
          right={
            <Toggle
              on={geo.ghostMode}
              onClick={() => setGhost(!geo.ghostMode)}
            />
          }
        />
        <Row
          icon={Users}
          title="Кто меня видит"
          subtitle={geo.whoCanSee === "all" ? "Все рядом" : "Только взаимные симпатии"}
          onClick={() =>
            setWhoCanSee(geo.whoCanSee === "all" ? "matches" : "all")
          }
          right={<ChevronRight size={18} color={C.muted} />}
        />
        <Row
          icon={ShieldCheck}
          title="Геоданные"
          subtitle={
            geo.granted
              ? `Зона активна • ячейка ${geo.cell?.slice(0, 10)}…`
              : "Геолокация выключена"
          }
          right={
            <span
              className="font-manrope text-[12px] font-semibold"
              style={{ color: geo.granted ? C.cool : C.muted }}
            >
              {geo.granted ? "ON" : "OFF"}
            </span>
          }
        />
      </Section>

      <Section title="Уведомления и лента">
        <Row
          icon={BellOff}
          title="Тихие часы"
          subtitle={
            quietHours.enabled
              ? "23:00–08:00 · пуши молчат, кроме важных"
              : "Выключены"
          }
          right={
            <Toggle
              on={quietHours.enabled}
              onClick={() => setQuietHours({ enabled: !quietHours.enabled })}
            />
          }
        />
        <MutedWordsRow words={mutedWords} onSave={setMutedWords} />
      </Section>

      <Section title="Оформление">
        <Row
          icon={theme === "light" ? Sun : Moon}
          title="Светлая тема"
          subtitle={theme === "light" ? "Включена" : "Сейчас тёмная"}
          right={<Toggle on={theme === "light"} onClick={toggleTheme} />}
        />
      </Section>

      <Section title="Подписка">
        <Row
          icon={Crown}
          title="Рядом+"
          subtitle={
            m.isPremium ? "Активна" : "Расширенные фильтры, «кому я понравился(ась)»"
          }
          onClick={() => go("paywall")}
          right={<ChevronRight size={18} color={C.muted} />}
        />
      </Section>

      <div className="px-5 mt-4 mb-8">
        <Btn full variant="ghost" onClick={() => go("splash")}>
          <LogOut size={18} /> Выйти
        </Btn>
        <p
          className="font-manrope text-[12px] text-center mt-3"
          style={{ color: C.muted }}
        >
          Точные координаты не хранятся. Только зашумлённая ячейка карты.
        </p>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="mt-5">
      <p
        className="font-manrope text-[12px] font-semibold uppercase tracking-wide px-5 mb-2"
        style={{ color: C.muted }}
      >
        {title}
      </p>
      <div
        className="mx-5 rounded-[20px] overflow-hidden"
        style={{
          backgroundColor: C.surface,
          border: `1px solid ${C.hairline}`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function Row({ icon: Icon, title, subtitle, right, onClick }) {
  const content = (
    <>
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: C.card }}
      >
        <Icon size={18} color={C.text2} />
      </div>
      <div className="flex-1 min-w-0">
        <p
          className="font-manrope font-semibold text-[14px]"
          style={{ color: C.text }}
        >
          {title}
        </p>
        <p
          className="font-manrope text-[12px] truncate"
          style={{ color: C.text2 }}
        >
          {subtitle}
        </p>
      </div>
      {right}
    </>
  );

  if (!onClick) {
    return (
      <div
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
        style={{ borderBottom: `1px solid ${C.hairline}` }}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:opacity-70"
      style={{ borderBottom: `1px solid ${C.hairline}` }}
    >
      {content}
    </button>
  );
}

function MutedWordsRow({ words, onSave }) {
  const [val, setVal] = useState((words || []).join(", "));
  const rowBorder = { borderBottom: "1px solid " + C.hairline };
  const iconWrapStyle = { backgroundColor: "rgba(127,127,127,0.12)" };
  const labelStyle = { color: C.text };
  const hintStyle = { color: C.text2 };
  const inputStyle = {
    backgroundColor: C.surface,
    color: C.text,
    border: "1px solid " + C.hairline,
  };
  return (
    <div className="px-4 py-3.5" style={rowBorder}>
      <div className="flex items-center gap-3 mb-2">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={iconWrapStyle}
        >
          <VolumeX size={18} color={C.text2} />
        </div>
        <div className="flex-1 min-w-0">
          <p
            className="font-manrope font-semibold text-[14px]"
            style={labelStyle}
          >
            Скрытые слова в ленте
          </p>
          <p className="font-manrope text-[12px]" style={hintStyle}>
            Через запятую. Посты с этими словами прячутся.
          </p>
        </div>
      </div>
      <input
        value={val}
        onChange={(e) => setVal(e.target.value)}
        onBlur={() => onSave(parseMuteInput(val))}
        placeholder="реклама, политика, спам"
        className="w-full h-[42px] px-3 rounded-[12px] font-manrope text-[13px] outline-none"
        style={inputStyle}
      />
    </div>
  );
}

function Toggle({ on, onClick }) {
  return (
    <button
      onClick={onClick}
      className="w-12 h-7 rounded-full relative transition-colors duration-200"
      style={{ backgroundColor: on ? C.cool : C.hairline }}
    >
      <span
        className="absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all duration-200"
        style={{ left: on ? 22 : 2 }}
      />
    </button>
  );
}
