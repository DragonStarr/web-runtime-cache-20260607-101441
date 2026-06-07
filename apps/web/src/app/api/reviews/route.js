// Отзывы после встречи — ДВУСТОРОННИЙ скрытый reveal (как Airbnb).
// Чужие теги открываются только когда ОБА оставили отзыв. Отзывы пересчитывают trust level.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { normalizePositiveReviewTags } from "@/lib/reviews";

async function isParticipant(matchId, me) {
  const r = await sql`SELECT 1 FROM matches
    WHERE id = ${matchId} AND (user_a = ${me} OR user_b = ${me}) LIMIT 1`;
  return r.length > 0;
}

// id партнёра по мэтчу, если me — участник; иначе null.
async function partnerOf(matchId, me) {
  const r = await sql`SELECT user_a, user_b FROM matches WHERE id = ${matchId} LIMIT 1`;
  if (!r.length) return null;
  const m = r[0];
  if (m.user_a !== me && m.user_b !== me) return null;
  return m.user_a === me ? m.user_b : m.user_a;
}

export async function GET(request) {
  const me = await getUserId(request);
  if (!me)
    return Response.json({ revealed: false, mineSubmitted: false, targetTags: [], myTags: [] });
  const url = new URL(request.url);
  const matchId = url.searchParams.get("matchId");
  const targetId = url.searchParams.get("targetId");
  if (!matchId || !targetId)
    return Response.json({ error: "Нужны matchId и targetId" }, { status: 400 });
  if (!(await isParticipant(matchId, me)))
    return Response.json({ error: "Нет доступа" }, { status: 403 });

  const mine = await sql`SELECT tags FROM reviews
    WHERE match_id = ${matchId} AND reviewer_id = ${me} LIMIT 1`;
  const theirs = await sql`SELECT tags FROM reviews
    WHERE match_id = ${matchId} AND reviewer_id = ${targetId} LIMIT 1`;
  const revealed = mine.length > 0 && theirs.length > 0;
  return Response.json({
    mineSubmitted: mine.length > 0,
    revealed,
    myTags: mine[0]?.tags || [],
    targetTags: revealed ? theirs[0]?.tags || [] : [],
  });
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
  const { matchId, targetId, tags } = body || {};
  if (!matchId || !targetId || !Array.isArray(tags))
    return Response.json({ error: "Нужны matchId, targetId, tags[]" }, { status: 400 });

  // Жёсткая проверка: оцениваем ТОЛЬКО реального партнёра по этому мэтчу.
  // Иначе можно было накрутить trust_level любому пользователю.
  const partner = await partnerOf(matchId, me);
  if (!partner) return Response.json({ error: "Нет доступа" }, { status: 403 });
  if (targetId === me)
    return Response.json({ error: "Нельзя оценивать себя" }, { status: 400 });
  if (targetId !== partner)
    return Response.json({ error: "Можно оценить только партнёра по мэтчу" }, { status: 400 });

  const reviewTags = normalizePositiveReviewTags(tags);
  if (!reviewTags.ok) {
    return Response.json({ error: reviewTags.error }, { status: 400 });
  }
  const clean = reviewTags.tags;
  await sql`INSERT INTO reviews (match_id, reviewer_id, target_id, tags)
    VALUES (${matchId}, ${me}, ${targetId}, ${JSON.stringify(clean)}::jsonb)
    ON CONFLICT (match_id, reviewer_id) DO UPDATE SET tags = EXCLUDED.tags, created_at = now()`;

  // Пересчёт trust level цели: база 1 + число уникальных рецензентов (кап 4).
  const cnt = await sql`SELECT count(DISTINCT reviewer_id)::int AS n
    FROM reviews WHERE target_id = ${targetId}`;
  const tl = Math.min(4, 1 + (cnt[0]?.n || 0));
  await sql`UPDATE profiles SET trust_level = ${tl} WHERE id = ${targetId}`;

  const theirs = await sql`SELECT tags FROM reviews
    WHERE match_id = ${matchId} AND reviewer_id = ${targetId} LIMIT 1`;
  const revealed = theirs.length > 0;
  return Response.json({
    ok: true,
    mineSubmitted: true,
    revealed,
    targetTags: revealed ? theirs[0]?.tags || [] : [],
  });
}
