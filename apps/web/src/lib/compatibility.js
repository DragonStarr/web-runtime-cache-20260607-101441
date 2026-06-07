// Движок совместимости по вопросам (глубина профиля).
// РЕФЕРЕНС (июнь 2026), логика взята как ПАТТЕРН (не копипаст репо):
//  - Duolicious (open-source dating): анкетные вопросы + важность ответа
//  - OkCupid match algorithm: двустороннее взвешенное согласие (геом. среднее)
// Вопросы/тексты/формулы — наши. Всё чистые функции — тестируемы.

// Банк вопросов: короткий, живой, про совместный вайб/ценности.
// id стабилен (не менять) — по нему хранятся ответы.
export const QUESTION_BANK = [
  {
    id: "meet",
    text: "Как быстро любишь переходить от переписки к встрече?",
    options: [
      "В тот же день",
      "За пару дней",
      "Когда как",
      "Сначала долго общаться",
    ],
  },
  {
    id: "energy",
    text: "Идеальный вечер — это…",
    options: ["Шумная тусовка", "Маленькая компания", "Вдвоём", "Дома одному"],
  },
  {
    id: "plan",
    text: "Ты скорее…",
    options: ["Всё планирую", "Импровизирую", "Золотая середина"],
  },
  {
    id: "morning",
    text: "Жаворонок или сова?",
    options: ["Жаворонок", "Сова", "Зависит от дня"],
  },
  {
    id: "values",
    text: "Что важнее в отношениях?",
    options: ["Общие цели", "Страсть", "Спокойствие", "Свобода"],
  },
  {
    id: "weekend",
    text: "Идеальные выходные?",
    options: ["Путешествие", "Город и культура", "Природа", "Домашний чил"],
  },
  {
    id: "texting",
    text: "Твой стиль переписки?",
    options: [
      "Часто и подробно",
      "Коротко по делу",
      "Голосовые",
      "Лучше вживую",
    ],
  },
  {
    id: "future",
    text: "Чего ищешь сейчас?",
    options: [
      "Серьёзные отношения",
      "Посмотрим",
      "Дружба и общение",
      "Лёгкость",
    ],
  },
];

export const IMPORTANCE = {
  ignore: 0,
  a_little: 1,
  somewhat: 10,
  very: 50,
};

const QUESTION_IDS = new Set(QUESTION_BANK.map((q) => q.id));
export function questionById(id) {
  return QUESTION_BANK.find((q) => q.id === id) || null;
}

// Нормализация ответов: отбрасываем неизвестные id, пустые choice
// и некорректную важность (безопасно принимаем вход из БД/клиента).
export function normalizeAnswers(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [qid, val] of Object.entries(raw)) {
    if (!QUESTION_IDS.has(qid) || !val || typeof val !== "object") continue;
    const choice = typeof val.choice === "string" ? val.choice : null;
    if (!choice) continue;
    const q = questionById(qid);
    if (!q.options.includes(choice)) continue;
    const importance =
      IMPORTANCE[val.importance] != null ? val.importance : "somewhat";
    out[qid] = { choice, importance };
  }
  return out;
}

// Однонаправленный балл: насколько ОТВЕТЫ «them» устраивают «me»,
// взвешенный по важности, которую «me» придаёт вопросу. null — нет общих вопросов с весом.
export function directionScore(meAns, themAns) {
  let matched = 0;
  let total = 0;
  for (const [qid, mine] of Object.entries(meAns)) {
    const theirs = themAns[qid];
    if (!theirs) continue;
    const w = IMPORTANCE[mine.importance] ?? 0;
    if (w === 0) continue;
    total += w;
    if (theirs.choice === mine.choice) matched += w;
  }
  if (total === 0) return null;
  return matched / total;
}

// Двусторонняя совместимость (OkCupid-style геом. среднее двух направлений).
// Возвращает { percent, answered, agree[], differ[] } или null-percent при нехватке данных.
export function answerCompatibility(meRaw, themRaw) {
  const me = normalizeAnswers(meRaw);
  const them = normalizeAnswers(themRaw);
  const sharedIds = Object.keys(me).filter((id) => them[id]);
  const agree = [];
  const differ = [];
  for (const id of sharedIds) {
    const q = questionById(id);
    if (me[id].choice === them[id].choice) {
      agree.push({ id, text: q.text, choice: me[id].choice });
    } else {
      differ.push({
        id,
        text: q.text,
        mine: me[id].choice,
        theirs: them[id].choice,
      });
    }
  }
  const d1 = directionScore(me, them);
  const d2 = directionScore(them, me);
  let percent = null;
  if (d1 != null && d2 != null) {
    percent = Math.round(Math.sqrt(Math.max(0, d1) * Math.max(0, d2)) * 100);
  } else if (d1 != null) {
    percent = Math.round(d1 * 100);
  } else if (d2 != null) {
    percent = Math.round(d2 * 100);
  }
  return { percent, answered: sharedIds.length, agree, differ };
}

// Итоговая совместимость: бленд интересов (0..1) и ответов.
// Если общих ответов мало (<minAnswers) — опираемся только на интересы
// (обратная совместимость со старыми профилями без ответов).
export function combinedCompatibility(
  interestScore01,
  answerResult,
  { minAnswers = 2, answerWeight = 0.5 } = {},
) {
  const interestPct = Math.max(
    0,
    Math.min(100, Math.round((Number(interestScore01) || 0) * 100)),
  );
  const ar = answerResult || {};
  if (ar.percent == null || (ar.answered || 0) < minAnswers) {
    return { percent: interestPct, usedAnswers: false };
  }
  const blended = Math.round(
    interestPct * (1 - answerWeight) + ar.percent * answerWeight,
  );
  return { percent: Math.max(1, Math.min(100, blended)), usedAnswers: true };
}
