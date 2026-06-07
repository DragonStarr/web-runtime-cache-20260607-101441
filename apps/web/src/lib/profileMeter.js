// Прогресс заполнения профиля (референс Hinge/LinkedIn: % + что добавить дальше).
// Подталкивает заполнить профиль → живые анкеты вместо пустых.

export const PROFILE_FIELDS = [
  { id: "name", label: "Имя", weight: 1, has: (p) => !!(p.name && String(p.name).trim()) },
  { id: "age", label: "Возраст", weight: 1, has: (p) => Number.isFinite(p.age) && p.age >= 18 },
  {
    id: "photo",
    label: "Фото",
    weight: 2,
    has: (p) => !!(p.photo || (Array.isArray(p.photos) && p.photos.length)),
  },
  {
    id: "photos3",
    label: "Ещё фото",
    weight: 1,
    has: (p) => Array.isArray(p.photos) && p.photos.length >= 3,
  },
  {
    id: "bio",
    label: "О себе",
    weight: 1,
    has: (p) => !!(p.bio && String(p.bio).trim().length >= 10),
  },
  {
    id: "interests",
    label: "Интересы",
    weight: 1,
    has: (p) => Array.isArray(p.interests) && p.interests.length >= 3,
  },
  { id: "topic", label: "Тема", weight: 1, has: (p) => !!(p.topic && p.topic !== "all") },
];

export function profileCompleteness(profile = {}) {
  const total = PROFILE_FIELDS.reduce((s, f) => s + f.weight, 0);
  let got = 0;
  const missing = [];
  for (const f of PROFILE_FIELDS) {
    if (f.has(profile)) got += f.weight;
    else missing.push({ id: f.id, label: f.label });
  }
  return { percent: Math.round((got / total) * 100), missing, complete: missing.length === 0 };
}

export function nextProfileTip(profile = {}) {
  const { missing } = profileCompleteness(profile);
  return missing.length ? missing[0].label : null;
}
