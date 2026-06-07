// Логика Telegram-бота «Рядом»: ненавязчивые нудж-уведомления + рекомендации
// на основе предпочтений (тем), которые человек выбрал в начале (онбординг/анкета).
// Чистые функции — реальная отправка через grammY (РЕФЕРЕНС: grammyjs/grammY +
// Cloud Scheduler/cron для расписания). Бот шлёт только по согласию (botOptIn).
import { activeTopic } from "./activeSearch.js";

const QUIET_START = 23; // тихие часы 23:00–09:00 — не дёргаем
const QUIET_END = 9;

export function isWeekend(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const day = d.getDay(); // 0 вс, 6 сб
  return day === 0 || day === 6;
}

export function inQuietHours(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const h = d.getHours();
  return h >= QUIET_START || h < QUIET_END;
}

// Подобрать тему-рекомендацию под предпочтения (приоритет «социальным» темам).
function preferredTopic(topics) {
  const list = Array.isArray(topics) ? topics : [];
  const order = ["party", "drinks", "walk", "coffee", "sport", "talk", "books", "moto", "biz"];
  for (const t of order) if (list.includes(t)) return t;
  return list[0] || "walk";
}

// Главная функция: сформировать нудж или null (если не время / тихие часы / нет согласия).
export function buildNudge(profile, now = new Date()) {
  if (!profile) return null;
  if (profile.botOptIn === false) return null; // только по явному согласию
  const d = now instanceof Date ? now : new Date(now);
  if (inQuietHours(d)) return null;

  const topic = preferredTopic(profile.topics);
  const t = activeTopic(topic);
  const emoji = t ? t.emoji : "📍";
  const label = t ? t.label.toLowerCase() : "прогуляться";

  if (isWeekend(d)) {
    return {
      topic,
      text: `${emoji} Выходные! Рядом уже ищут компанию — «${label}». Заглянешь в приложение?`,
      cta: "Открыть «Рядом»",
    };
  }
  // будни: мягче и реже — только вечером (с 18:00 до тихих часов)
  if (d.getHours() >= 18) {
    return {
      topic,
      text: `${emoji} Кто-то рядом не против «${label}» сегодня вечером. Посмотришь, кто поблизости?`,
      cta: "Открыть «Рядом»",
    };
  }
  return null;
}
