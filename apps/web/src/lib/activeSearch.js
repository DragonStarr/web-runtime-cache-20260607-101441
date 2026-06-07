// «Активный поиск» — таксишный бродкаст «кто рядом готов прямо сейчас».
// Человек запускает поиск по теме (бар, прогулка, кофе...), пишет короткий
// коммент — и всем, кто рядом, включил активный поиск по ЭТОЙ теме и проходит
// по фильтрам (пол/возраст/радиус), приходит уведомление с ЗОНОЙ (не точкой).
// Гео-приватность — через formatZone (зона 300–700 м), точные коорды не шлём.
//
// Идея/паттерн — РЕФЕРЕНС: minglr ("real people nearby", mood-фильтры),
// Social Discovery (routes/events), таксишный request-broadcast (Curb).
// Рассылка получателям — РЕФЕРЕНС Postgres LISTEN/NOTIFY (см. route).
import { haversine, formatZone } from "./geo.js";

// Каталог тем активного поиска. Лейблы намеренно мягкие (не «водка», а «по бокальчику»).
export const ACTIVE_TOPICS = [
  { id: "walk", label: "Прогуляться", emoji: "🚶" },
  { id: "coffee", label: "Кофе", emoji: "☕" },
  { id: "drinks", label: "Бар / по бокальчику", emoji: "🍷" },
  { id: "food", label: "Перекусить", emoji: "🍜" },
  { id: "sport", label: "Спорт / зал", emoji: "🏋️" },
  { id: "party", label: "Компания на вечер", emoji: "🎉" },
  { id: "talk", label: "Просто поболтать", emoji: "💬" },
];

export const ACTIVE_TOPIC_IDS = ACTIVE_TOPICS.map((t) => t.id);

export function activeTopic(id) {
  return ACTIVE_TOPICS.find((t) => t.id === id) || null;
}

// TTL бродкаста — 2 часа (потом протухает, чтобы не было «мёртвых» поисков).
export const BROADCAST_TTL_MS = 2 * 60 * 60 * 1000;

// Жёсткие лимиты возраста (совпадают с features.js — 18+).
const AGE_FLOOR = 18;
const AGE_CEIL = 100;

// --- Смягчение грубого текста ---
// Не цензура ради цензуры, а чтобы публичный бродкаст не звучал агрессивно (ТЗ:
// «чтобы не было слишком грубо»). Кириллица: НЕ используем \b (ASCII-only), берём
// явные стеммы с классом [а-яё]* (флаг i ловит верхний регистр).
const SOFTEN_RULES = [
  [/водк[а-яё]*/giu, "по бокальчику"],
  [/бухл[а-яё]*/giu, "посиделки"],
  [/бухат[ьи][а-яё]*/giu, "посидеть"],
  [/напит[ьи][а-яё]*/giu, "отдохнуть"],
  [/пива[сн][а-яё]*/giu, "по бокальчику"],
  [/нажрат[а-яё]*/giu, "посидеть"],
  [/бухаем/giu, "посидим"],
];

export function softenText(text, maxLen = 140) {
  if (typeof text !== "string") return "";
  let out = text.trim().replace(/\s+/g, " ");
  for (const [re, repl] of SOFTEN_RULES) out = out.replace(re, repl);
  if (out.length > maxLen) out = out.slice(0, maxLen).trimEnd() + "…";
  return out;
}

function clampAge(n, fallback) {
  const v = Math.trunc(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(AGE_FLOOR, Math.min(AGE_CEIL, v));
}

// Можно ли пользователю ЗАПУСКАТЬ активный поиск.
// Требуем: возраст 18+, пол указан (для фильтра аудитории), тема — отдельно.
export function canStartSearch(profile) {
  if (!profile) return { ok: false, reason: "Нет профиля" };
  const age = Math.trunc(Number(profile.age));
  if (!Number.isFinite(age) || age < AGE_FLOOR) {
    return { ok: false, reason: "Активный поиск доступен с 18 лет" };
  }
  if (!profile.gender) {
    return { ok: false, reason: "Укажите пол в профиле — это нужно для фильтра" };
  }
  return { ok: true, reason: "" };
}

// Нормализуем фильтр аудитории, который ставит инициатор (кому показывать бродкаст).
export function normalizeAudience(audience = {}) {
  const allGenders = ["m", "f", "other"];
  let genders = Array.isArray(audience.genders)
    ? audience.genders.filter((g) => allGenders.includes(g))
    : [];
  if (genders.length === 0) genders = allGenders.slice(); // по умолчанию — все
  const ageMin = clampAge(audience.ageMin, AGE_FLOOR);
  const ageMaxRaw = clampAge(audience.ageMax, AGE_CEIL);
  const ageMax = Math.max(ageMin, ageMaxRaw);
  const radiusM = Math.max(
    300,
    Math.min(15000, Math.trunc(Number(audience.radiusM)) || 3000),
  );
  return { genders, ageMin, ageMax, radiusM };
}

// Собрать объект бродкаста (то, что уйдёт в БД и разошлётся).
export function buildBroadcast({ initiator, topic, text, audience, now = Date.now() }) {
  const gate = canStartSearch(initiator);
  if (!gate.ok) return { ok: false, reason: gate.reason };
  if (!ACTIVE_TOPIC_IDS.includes(topic)) {
    return { ok: false, reason: "Неизвестная тема" };
  }
  return {
    ok: true,
    broadcast: {
      initiatorId: initiator.id,
      initiatorName: initiator.name || "Кто-то",
      initiatorGender: initiator.gender || null,
      initiatorAge: clampAge(initiator.age, AGE_FLOOR),
      topic,
      text: softenText(text),
      audience: normalizeAudience(audience),
      createdAt: now,
      expiresAt: now + BROADCAST_TTL_MS,
    },
  };
}

export function isExpired(broadcast, now = Date.now()) {
  return !broadcast || (broadcast.expiresAt ?? 0) <= now;
}

// Подходит ли получатель под бродкаст?
// 1) не сам инициатор, 2) не в блоке, 3) активный поиск по этой теме включён,
// 4) пол/возраст получателя проходят фильтр инициатора, 5) дистанция <= радиуса, 6) не протух.
export function matchesAudience(recipient, broadcast, opts = {}) {
  const now = opts.now ?? Date.now();
  if (!recipient || !broadcast) return false;
  if (isExpired(broadcast, now)) return false;
  if (recipient.id === broadcast.initiatorId) return false;

  if (Array.isArray(recipient.blockedIds) && recipient.blockedIds.includes(broadcast.initiatorId)) {
    return false;
  }

  const subs = recipient.activeTopics || recipient.activeSearchTopics;
  if (!Array.isArray(subs) || !subs.includes(broadcast.topic)) return false;

  const aud = broadcast.audience || {};
  if (Array.isArray(aud.genders) && recipient.gender && !aud.genders.includes(recipient.gender)) {
    return false;
  }
  const rAge = Math.trunc(Number(recipient.age));
  if (Number.isFinite(rAge)) {
    if (rAge < (aud.ageMin ?? AGE_FLOOR) || rAge > (aud.ageMax ?? AGE_CEIL)) return false;
  }

  const a = opts.initiatorLoc || broadcast.initiatorLoc;
  const b = opts.recipientLoc || recipient.fuzzedLoc;
  if (a && b) {
    const d = haversine(a, b);
    if (d > (aud.radiusM ?? 3000)) return false;
  }
  return true;
}

// Текст уведомления получателю. Дистанция — ЗОНОЙ (formatZone), не точкой.
export function notificationFor(broadcast, distanceM) {
  const t = activeTopic(broadcast.topic);
  const emoji = t ? t.emoji : "📍";
  const name = broadcast.initiatorName || "Кто-то";
  const zone = Number.isFinite(distanceM) ? ` в ${formatZone(distanceM)}` : " рядом";
  const title = `${emoji} ${name}${zone}`;
  const body = broadcast.text ? `«${broadcast.text}» — откликнись` : "ищет компанию — откликнись";
  return { title, body };
}

// Отобрать и отсортировать активные бродкасты для получателя (ближе+свежее выше).
export function inboxFor(recipient, broadcasts, opts = {}) {
  const now = opts.now ?? Date.now();
  const rl = opts.recipientLoc || recipient.fuzzedLoc || null;
  const list = (broadcasts || [])
    .filter((b) => matchesAudience(recipient, b, { ...opts, now }))
    .map((b) => {
      const a = b.initiatorLoc || opts.initiatorLoc || null;
      const d = a && rl ? haversine(a, rl) : null;
      return { broadcast: b, distanceM: d, notification: notificationFor(b, d) };
    });
  list.sort((x, y) => {
    const dx = x.distanceM ?? Infinity;
    const dy = y.distanceM ?? Infinity;
    if (dx !== dy) return dx - dy;
    return (y.broadcast.createdAt ?? 0) - (x.broadcast.createdAt ?? 0);
  });
  return list;
}
