// Профиль текущего пользователя. GET — прочитать, POST — апсертить (онбординг/настройки).
// Координаты фаззатся на сервере; точные сохраняем отдельно и наружу не отдаём.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { planarLaplace, latLngToCell } from "@/lib/geo";
import {
  hasFullAccess,
  accessReason,
  normalizePhotos,
} from "@/lib/entitlements";
import { normalizeAnswers } from "@/lib/compatibility";
import { normalizeTelegramUsername } from "@/lib/contact";

const EPSILON = 0.005;

function shape(p) {
  // Единый расчёт доступа: только явный премиум/срочный доступ, без вечного гендерного гейта.
  const full = hasFullAccess(p);
  return {
    id: p.id,
    name: p.name,
    age: p.age,
    gender: p.gender,
    topic: p.topic,
    interests: p.interests || [],
    status: p.status,
    bio: p.bio || "",
    photo: p.photo_url,
    photos: normalizePhotos(p.photos),
    photoStatus: p.photo_status,
    telegramUsername: p.telegram_username || "",
    trustLevel: p.trust_level,
    isPremium: p.is_premium,
    premiumUntil: p.premium_until ?? null,
    hasFullAccess: full,
    accessReason: accessReason(p),
    verified: p.verified,
    ghostMode: p.ghost_mode,
    whoCanSee: p.who_can_see,
    answers: p.answers || {},
  };
}

export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ authed: false, profile: null });
  const rows =
    await sql`SELECT id, name, age, gender, topic, interests, status, bio, photo_url,
      photos, photo_status, telegram_username, trust_level, is_premium, premium_until, verified, ghost_mode, who_can_see, answers
    FROM profiles WHERE id = ${me}`;
  if (!rows.length) return Response.json({ authed: true, profile: null });
  return Response.json({ authed: true, profile: shape(rows[0]) });
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const {
    name,
    age,
    gender,
    topic,
    interests,
    status,
    bio,
    photo,
    photos,
    photoStatus,
    telegramUsername,
    whoCanSee,
    ghostMode,
    location,
  } = body || {};

  // Серверная валидация (не доверяем клиенту): 18+, длины, размер списков.
  const safeAge = Math.max(18, Math.min(100, Math.trunc(Number(age)) || 18));
  const safeName = String(name ?? "").slice(0, 60);
  const safeStatus = String(status ?? "").slice(0, 120);
  const safeBio = String(bio ?? "").slice(0, 300);
  const safeInterests = Array.isArray(interests)
    ? interests.filter((t) => typeof t === "string").slice(0, 20)
    : [];
  const safeGender = ["m", "f", "other"].includes(gender) ? gender : null;
  // Мультифото: нормализуем (дедуп + лимит MAX_PHOTOS). Первое фото — основное (photo_url).
  const safePhotos = normalizePhotos(photos);
  const mainPhoto = photo ?? safePhotos[0] ?? null;
  const safeTelegramUsername = normalizeTelegramUsername(telegramUsername);
  // Ответы на вопросы совместимости валидируем на сервере (id/вариант/важность).
  const safeAnswers = normalizeAnswers(body?.answers);

  let fuzzed = null;
  let cell = null;
  if (
    location &&
    typeof location.lat === "number" &&
    typeof location.lng === "number"
  ) {
    fuzzed = planarLaplace(location.lat, location.lng, EPSILON);
    cell = latLngToCell(fuzzed.lat, fuzzed.lng);
  }

  await sql`
    INSERT INTO profiles
      (id, name, age, gender, topic, interests, status, bio, photo_url, photos, photo_status,
       telegram_username, who_can_see, ghost_mode, answers, true_lat, true_lng, fuzzed_lat, fuzzed_lng, cell, last_active)
    VALUES (${me}, ${safeName}, ${safeAge}, ${safeGender}, ${topic ?? null},
      ${JSON.stringify(safeInterests)}::jsonb, ${safeStatus}, ${safeBio}, ${mainPhoto},
      ${JSON.stringify(safePhotos)}::jsonb,
      ${photoStatus ?? "none"}, ${safeTelegramUsername || null}, ${whoCanSee ?? "all"}, ${ghostMode ?? false},
      ${JSON.stringify(safeAnswers)}::jsonb,
      ${location?.lat ?? null}, ${location?.lng ?? null},
      ${fuzzed?.lat ?? null}, ${fuzzed?.lng ?? null}, ${cell}, now())
    ON CONFLICT (id) DO UPDATE SET
      name = COALESCE(NULLIF(EXCLUDED.name, ''), profiles.name),
      age = EXCLUDED.age,
      gender = COALESCE(EXCLUDED.gender, profiles.gender),
      topic = COALESCE(EXCLUDED.topic, profiles.topic),
      interests = EXCLUDED.interests,
      status = EXCLUDED.status,
      bio = EXCLUDED.bio,
      photo_url = COALESCE(EXCLUDED.photo_url, profiles.photo_url),
      photos = EXCLUDED.photos,
      photo_status = EXCLUDED.photo_status,
      telegram_username = COALESCE(EXCLUDED.telegram_username, profiles.telegram_username),
      who_can_see = EXCLUDED.who_can_see,
      ghost_mode = EXCLUDED.ghost_mode,
      answers = EXCLUDED.answers,
      true_lat = COALESCE(EXCLUDED.true_lat, profiles.true_lat),
      true_lng = COALESCE(EXCLUDED.true_lng, profiles.true_lng),
      fuzzed_lat = COALESCE(EXCLUDED.fuzzed_lat, profiles.fuzzed_lat),
      fuzzed_lng = COALESCE(EXCLUDED.fuzzed_lng, profiles.fuzzed_lng),
      cell = COALESCE(EXCLUDED.cell, profiles.cell),
      last_active = now()
  `;

  const rows =
    await sql`SELECT id, name, age, gender, topic, interests, status, bio, photo_url,
      photos, photo_status, telegram_username, trust_level, is_premium, premium_until, verified, ghost_mode, who_can_see, answers
    FROM profiles WHERE id = ${me}`;
  return Response.json({ ok: true, profile: shape(rows[0]) });
}
