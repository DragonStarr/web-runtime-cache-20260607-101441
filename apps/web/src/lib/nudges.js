// «Возвращающие» сообщения бота (как у Дайвинчика/@leomatchbot, 13.8M MAU), НО честные.
// Главный принцип: НИКОГДА не врём про активность и не выдумываем числа.
//
// ПОЧЕМУ так (июнь 2026, по Reteno/Braze/Appbot push-best-practices + Дайвинчик-референс):
//  • Лучшие нуджи 2026 — поведенческие, с одной целью, редкие. Перелив уведомлений =>
//    мьют/удаление. Поэтому жёсткие лимиты частоты + тихие часы + бэк-офф при игноре.
//  • Антипаттерн, который мы СОЗНАТЕЛЬНО НЕ используем: фейковая толпа
//    («5 новых рядом!», «10 человек проявили интерес») при пустой базе. Это враньё и быстро палится
//    на холодном старте. Считаем это запрещённым (honestNearbyLine ниже не даёт это сделать).
//  • Шлём только на РЕАЛЬНОЕ событие/состояние пользователя: взаимная симпатия, отклик на активный поиск,
//    сообщение от человека из чата, незаполненный профиль, обновился бесплатный rewind, истёк твой поиск.
//  • «Возвращающие» нуджи без чисел формулируем через возможность, а не факт
//    («рядом могли появиться новые люди»), и только если реально давно не заходил.
// Чистая логика, без сети/БД. Серверный планировщик (grammY + cron) дергает эти шаблоны.
// (референс структуры бота: devvsima/dating-bot — Михеланджело, аналог Лео; рассылка по grammY)

export const QUIET_HOURS = { startHour: 23, endHour: 9 }; // локальное время получателя

// Консервативно: лучше недослать, чем спамить. Эскалация только вниз (бэк-офф).
export const FREQUENCY = { maxPerDay: 1, maxPerWeek: 4, minGapHours: 20 };

// Порог, ниже которого НЕЛЬЗЯ называть число людей — иначе это выглядит как накрутка.
export const MIN_REAL_COUNT_TO_SHOW = 3;

const HOUR = 3600e3;
const DAY = 86400e3;

function pick(variants, seed) {
  const list = Array.isArray(variants) ? variants : [];
  if (list.length === 0) return "";
  const n = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : Math.floor(Math.random() * list.length);
  return list[n % list.length];
}

// Честная строка про «рядом». Число показываем ТОЛЬКО если оно реальное и >= порога.
// Иначе — формулировка через возможность (без вранья и без цифр).
export function honestNearbyLine(realCount) {
  const c = Number(realCount);
  if (Number.isFinite(c) && c >= MIN_REAL_COUNT_TO_SHOW) {
    return `Рядом сейчас ${c} ${plural(c, "человек", "человека", "человек")} с похожими интересами`;
  }
  return "Рядом могли появиться новые люди — загляни и проверь";
}

function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

// Каталог нуджей. requiresRealEvent=true => шлём ТОЛЬКО когда событие реально произошло.
// priority: чем меньше число, тем важнее (реальные события — выше ре-энгейджмента).
export const NUDGE_TYPES = {
  new_match: { priority: 1, requiresRealEvent: true, deepLink: "/?screen=matches" },
  new_message: { priority: 1, requiresRealEvent: true, deepLink: "/?screen=matches" },
  search_response: { priority: 2, requiresRealEvent: true, deepLink: "/?screen=activeSearch" },
  referral_activated: { priority: 2, requiresRealEvent: true, deepLink: "/?screen=invite" },
  profile_incomplete: { priority: 3, requiresRealEvent: false, deepLink: "/?screen=anketa" },
  no_photo: { priority: 3, requiresRealEvent: false, deepLink: "/?screen=anketa" },
  gender_missing: { priority: 3, requiresRealEvent: false, deepLink: "/?screen=anketa" },
  search_expired: { priority: 4, requiresRealEvent: true, deepLink: "/?screen=activeSearch" },
  rewind_refilled: { priority: 5, requiresRealEvent: false, deepLink: "/?screen=main" },
  comeback: { priority: 6, requiresRealEvent: false, deepLink: "/?screen=main" },
  prime_time: { priority: 6, requiresRealEvent: false, deepLink: "/?screen=activeSearch" },
};

const COPY = {
  new_match: {
    title: ["Взаимная симпатия 🔥", "Взаимно! 💚"],
    body: [
      (c) => `Вы понравились друг другу с ${c.name || "кем-то рядом"}. Напиши первым — момент не ждёт.`,
      (c) => `${c.name || "Человек рядом"} тоже отправил(а) симпатию. Открой чат, пока интерес горячий.`,
    ],
  },
  new_message: {
    title: ["Тебе написали ✉️"],
    body: [(c) => `${c.name || "Человек из чата"} прислал(а) сообщение. Не оставляй человека ждать.`],
  },
  search_response: {
    title: ["На твой клич откликнулись 🙋"],
    body: [
      (c) => `${c.name || "Кто-то рядом"} ответил(а) на твой активный поиск «${c.topicLabel || "встретиться"}». Загляни.`,
    ],
  },
  referral_activated: {
    title: ["Друг в деле 🎁"],
    body: [
      (c) => `${c.name || "Твой друг"} активировал(а) профиль по твоей ссылке — награда уже у тебя. Зови ещё.`,
    ],
  },
  profile_incomplete: {
    title: ["Профиль почти готов"],
    body: [() => "Допиши пару полей — так тебя чаще показывают и охотнее отправляют симпатию."],
  },
  no_photo: {
    title: ["Добавь фото 📸"],
    body: [() => "Анкеты с фото получают заметно больше симпатий. Загрузи одно — это быстро."],
  },
  gender_missing: {
    title: ["Укажи пол в профиле"],
    body: [() => "Без этого не работает активный поиск и фильтры. Отметь — займёт 5 секунд."],
  },
  search_expired: {
    title: ["Твой активный поиск завершился"],
    body: [() => "Окно в 2 часа закрылось. Хочешь продолжить — запусти новый клич рядом."],
  },
  rewind_refilled: {
    title: ["Бесплатный возврат снова доступен ↩️"],
    body: [() => "Случайно свайпнул(а) не туда? Сегодня снова можно вернуть анкету."],
  },
  comeback: {
    title: ["Давно не заходил(а)"],
    body: [(c) => `${honestNearbyLine(c.realNearbyCount)}.`],
  },
  prime_time: {
    title: ["Вечер — удачное время познакомиться"],
    body: [() => "Люди активнее по вечерам. Кинь клич «кто рядом сейчас» — это бесплатно."],
  },
};

// Собрать одно сообщение по типу + контексту. Возвращает {ok,title,body,deepLink} или {ok:false}.
export function buildNudge(type, ctx = {}) {
  const meta = NUDGE_TYPES[type];
  const copy = COPY[type];
  if (!meta || !copy) return { ok: false, reason: "unknown_type" };
  if (meta.requiresRealEvent && !ctx.eventReal) {
    // Защита от вранья: «событийный» нудж без реального события не отправляем.
    return { ok: false, reason: "no_real_event" };
  }
  const seed = ctx.seed;
  const title = pick(copy.title, seed);
  const bodyItem = pick(copy.body, seed);
  const body = typeof bodyItem === "function" ? bodyItem(ctx) : bodyItem;
  return { ok: true, type, title, body, deepLink: meta.deepLink };
}

function inQuietHours(date, quiet = QUIET_HOURS) {
  const h = date.getHours();
  if (quiet.startHour > quiet.endHour) return h >= quiet.startHour || h < quiet.endHour;
  return h >= quiet.startHour && h < quiet.endHour;
}

// Бэк-офф: чем больше нуджей подряд проигнорировано, тем реже шлём (правило эскалации вниз).
export function backoffMultiplier(consecutiveIgnored = 0) {
  const n = Math.max(0, Number(consecutiveIgnored) || 0);
  if (n >= 5) return 0; // совсем замолкаем — уважаем «не интересно»
  if (n >= 3) return 3;
  if (n >= 1) return 1.5;
  return 1;
}

// Можно ли вообще сейчас слать нудж этому пользователю.
export function canSendNudge(state = {}, now = Date.now()) {
  if (state.optedOut) return { ok: false, reason: "opted_out" };
  const date = new Date(now);
  if (inQuietHours(date, state.quietHours || QUIET_HOURS)) {
    return { ok: false, reason: "quiet_hours" };
  }
  const sent = Array.isArray(state.sentHistory) ? state.sentHistory : [];
  const mult = backoffMultiplier(state.consecutiveIgnored);
  if (mult === 0) return { ok: false, reason: "backoff_muted" };
  const minGap = FREQUENCY.minGapHours * HOUR * mult;
  const last = sent.length ? Math.max(...sent) : 0;
  if (last && now - last < minGap) return { ok: false, reason: "too_soon" };
  const inDay = sent.filter((t) => now - t < DAY).length;
  if (inDay >= FREQUENCY.maxPerDay) return { ok: false, reason: "daily_cap" };
  const inWeek = sent.filter((t) => now - t < 7 * DAY).length;
  if (inWeek >= FREQUENCY.maxPerWeek) return { ok: false, reason: "weekly_cap" };
  return { ok: true };
}

// Выбрать лучший честный нудж по реальному состоянию пользователя (или null).
// Порядок: реальные события > подсказки по профилю > мягкий ре-энгейджмент.
export function nextNudgeFor(userState = {}, now = Date.now()) {
  const gate = canSendNudge(userState, now);
  if (!gate.ok) return null;
  const candidates = [];
  const u = userState;

  if (u.pendingMatch) candidates.push({ type: "new_match", ctx: { eventReal: true, name: u.pendingMatch.name } });
  if (u.unreadFromMatch) candidates.push({ type: "new_message", ctx: { eventReal: true, name: u.unreadFromMatch.name } });
  if (u.searchResponse) {
    candidates.push({ type: "search_response", ctx: { eventReal: true, name: u.searchResponse.name, topicLabel: u.searchResponse.topicLabel } });
  }
  if (u.referralActivated) candidates.push({ type: "referral_activated", ctx: { eventReal: true, name: u.referralActivated.name } });
  if (u.profileIncomplete) candidates.push({ type: "profile_incomplete", ctx: {} });
  if (u.noPhoto) candidates.push({ type: "no_photo", ctx: {} });
  if (u.genderMissing) candidates.push({ type: "gender_missing", ctx: {} });
  if (u.searchExpired) candidates.push({ type: "search_expired", ctx: { eventReal: true } });
  if (u.rewindRefilled) candidates.push({ type: "rewind_refilled", ctx: {} });

  // Ре-энгейджмент только если реально давно не заходил (>= 3 дней) — без выдуманных чисел.
  const away = now - (Number(u.lastActiveAt) || now);
  if (away >= 3 * DAY) {
    candidates.push({ type: "comeback", ctx: { realNearbyCount: u.realNearbyCount } });
  }
  if (u.primeTime && away >= DAY) {
    candidates.push({ type: "prime_time", ctx: {} });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => NUDGE_TYPES[a.type].priority - NUDGE_TYPES[b.type].priority);
  const best = candidates[0];
  return buildNudge(best.type, { ...best.ctx, seed: u.seed });
}
