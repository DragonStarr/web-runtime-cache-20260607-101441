// Дизайн-токены «Рядом».
// Значения C ссылаются на CSS-переменные (см. app/global.css), поэтому смена
// атрибута data-theme на <html> мгновенно перекрашивает весь UI — без правок экранов.
export const C = {
  bg: "var(--c-bg)",
  surface: "var(--c-surface)",
  card: "var(--c-card)",
  hairline: "var(--c-hairline)",
  text: "var(--c-text)",
  text2: "var(--c-text2)",
  muted: "var(--c-muted)",
  warm: "var(--c-warm)", // основные CTA, «живость»
  cool: "var(--c-cool)", // карта, онлайн/присутствие, успех
  like: "var(--c-like)",
  warning: "var(--c-warning)",
};

// Темы/разделы ЛК
export const TOPICS = [
  { id: "sport", name: "Спорт", icon: "Dumbbell", color: "#34E2C0" },
  { id: "party", name: "Тусовки", icon: "PartyPopper", color: "#FF6A3D" },
  { id: "biz", name: "Бизнес", icon: "Briefcase", color: "#7AA2FF" },
  { id: "moto", name: "Мото", icon: "Bike", color: "#FFB454" },
  { id: "books", name: "Книги", icon: "BookOpen", color: "#C792EA" },
  { id: "walk", name: "Гулять", icon: "Footprints", color: "#FF4D6D" },
];

export const INTEREST_TAGS = [
  "Кофе",
  "Бег",
  "Зал",
  "Книги",
  "Кино",
  "Музыка",
  "Гитара",
  "Велик",
  "Мотоциклы",
  "Путешествия",
  "Стартапы",
  "Дизайн",
  "Код",
  "Настолки",
  "Бар",
  "Вино",
  "Йога",
  "Горы",
  "Фотография",
  "Танцы",
  "Языки",
  "Котики",
  "Сериалы",
  "Аниме",
  "Концерты",
  "Шахматы",
  "Сноуборд",
  "Каток",
];

// Положительные теги для отзывов (только позитив, tbh/Gas-стиль)
export const POSITIVE_REVIEW_TAGS = [
  "Лёгкий в общении",
  "Пунктуальный",
  "Добрый",
  "Весёлый",
  "Внимательный",
  "Надёжный",
  "Интересный собеседник",
  "Спокойный",
  "Щедрый",
  "Открытый",
];

export const TRUST_LABELS = {
  0: "Новичок",
  1: "Знакомый",
  2: "Активный",
  3: "Проверенный",
  4: "Легенда",
};
