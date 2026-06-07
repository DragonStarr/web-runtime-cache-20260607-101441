// Контекстные эмодзи «в тему» — НЕ ИИ-присыпка. Каждый эмодзи привязан к смыслу
// соседнего элемента (тема/настроение), а не лепится «для красоты».
export const TOPIC_EMOJI = {
  all: "🧭",
  sport: "🏋️",
  party: "🎉",
  biz: "💼",
  moto: "🏍️",
  books: "📚",
  walk: "🚶",
  coffee: "☕",
  drinks: "🍷",
  food: "🍜",
  talk: "💬",
};

export function emojiForTopic(id) {
  return TOPIC_EMOJI[id] || "";
}

// Палитра эмодзи для «пасхалки» логотипа (вылетают при тапе). В тему «рядом/город/связь».
export const LOGO_BURST_EMOJI = ["📍", "✨", "🧭", "💛", "🫶", "🌆", "🔥", "🎈"];

// Награды пасхалки (детерминированы через rng — тестируемо). Взвешенный выбор.
// РЕФЕРЕНС эффекта вылета: canvas-confetti shapeFromText (emoji shapes).
export const EASTER_EGG_REWARDS = [
  { id: "boost", label: "Буст видимости на карте на 30 мин", weight: 3 },
  { id: "superlike", label: "+1 супер-отклик", weight: 4 },
  { id: "theme", label: "Секретная тема оформления", weight: 1 },
  { id: "nothing", label: "Просто хорошее настроение 🙂", weight: 6 },
];

// rng() -> [0,1). По умолчанию Math.random.
export function pickReward(rng = Math.random) {
  const total = EASTER_EGG_REWARDS.reduce((s, r) => s + r.weight, 0);
  let x = rng() * total;
  for (const r of EASTER_EGG_REWARDS) {
    if (x < r.weight) return r;
    x -= r.weight;
  }
  return EASTER_EGG_REWARDS[EASTER_EGG_REWARDS.length - 1];
}
