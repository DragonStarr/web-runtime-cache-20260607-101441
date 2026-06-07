// Лента «Что у тебя на душе». GET — посты+комменты+реакции из БД.
// POST {action:'post'|'comment'|'react'} — реальные записи. Базовый стоп-фильтр + rate-limit.
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { checkRate, looksLikeSpam, COMMENT_POLICY, POST_POLICY, REACTION_POLICY } from "@/lib/limits";

const REACTIONS = new Set(["heart", "support", "fire", "hug"]);

const STOP = [
  /(сука|бл[яа]д|х[уy]й|п[иe]зд|еба|муд[ао]к)/i,
  /(убью|сдохни|тварь)/i,
];

const RL = new Map();
function rateLimit(key, max = 20, windowMs = 60000) {
  const now = Date.now();
  const e = RL.get(key) || { n: 0, t: now };
  if (now - e.t > windowMs) {
    RL.set(key, { n: 1, t: now });
    return true;
  }
  if (e.n >= max) return false;
  e.n += 1;
  RL.set(key, e);
  return true;
}

export async function GET(request) {
  const me = await getUserId(request);
  const url = new URL(request.url);
  const topicQ = url.searchParams.get("topic");
  const cellQ = url.searchParams.get("cell");

  let blocked = new Set();
  if (me) {
    try {
      const brows = await sql`SELECT target_id FROM blocks WHERE blocker_id = ${me}`;
      brows.forEach((r) => blocked.add(r.target_id));
    } catch (e) {
      // таблица blocks может отсутствовать на старой БД — не валим ленту
    }
  }

  const allPosts = await sql`SELECT id, author_id, author, mood, text, place, topic, cell, likes, created_at, expires_at
    FROM posts
    WHERE status = 'approved'
      AND (expires_at IS NULL OR expires_at > now())
      AND (${topicQ}::text IS NULL OR topic = ${topicQ})
      AND (${cellQ}::text IS NULL OR cell = ${cellQ})
    ORDER BY created_at DESC LIMIT 100`;
  const posts = allPosts.filter((p) => !blocked.has(p.author_id));
  if (!posts.length) return Response.json({ posts: [] });

  const ids = posts.map((p) => p.id);
  const comments = await sql`SELECT id, post_id, author, text, created_at
    FROM post_comments WHERE post_id = ANY(${ids}::text[]) ORDER BY created_at ASC`;
  const byPost = {};
  comments.forEach((c) => {
    (byPost[c.post_id] = byPost[c.post_id] || []).push({
      id: Number(c.id),
      a: c.author,
      t: c.text,
    });
  });

  const myReactions = {};
  const reactionCounts = {};
  const countRows = await sql`SELECT post_id, reaction, COUNT(*)::int AS count
    FROM post_reactions
    WHERE post_id = ANY(${ids}::text[])
    GROUP BY post_id, reaction`;
  countRows.forEach((r) => {
    reactionCounts[r.post_id] = reactionCounts[r.post_id] || {};
    reactionCounts[r.post_id][r.reaction || "heart"] = Number(r.count) || 0;
  });
  if (me) {
    const rr = await sql`SELECT post_id, reaction FROM post_reactions
      WHERE user_id = ${me} AND post_id = ANY(${ids}::text[])`;
    rr.forEach((r) => {
      myReactions[r.post_id] = r.reaction || "heart";
    });
  }

  return Response.json({
    posts: posts.map((p) => ({
      id: p.id,
      author: p.author,
      mood: p.mood,
      text: p.text,
      place: p.place,
      topic: p.topic ?? null,
      cell: p.cell ?? null,
      likes: p.likes,
      reactions: reactionCounts[p.id] || (p.likes ? { heart: Number(p.likes) || 0 } : {}),
      ts: p.created_at,
      expiresAt: p.expires_at ?? null,
      comments: byPost[p.id] || [],
      reacted: !!myReactions[p.id],
      myReaction: myReactions[p.id] || null,
    })),
  });
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  if (!rateLimit(`feed:${me}`)) {
    return Response.json({ error: "Слишком часто." }, { status: 429 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }

  const { action } = body || {};
  const prof = await sql`SELECT name FROM profiles WHERE id = ${me}`;
  const authorName = prof[0]?.name || "Аноним";

  if (action === "post") {
    const text = (body.text || "").toString().trim();
    if (!text) return Response.json({ error: "Пустой текст" }, { status: 400 });
    if (STOP.some((re) => re.test(text))) {
      return Response.json(
        { error: "Грубые слова — переформулируйте мягче 🤝" },
        { status: 400 },
      );
    }
    // Анти-спам постов (тоже для всех тарифов): дедуп + частота + эвристика.
    const spP = looksLikeSpam(text, POST_POLICY);
    if (spP.spam) {
      return Response.json(
        { error: "Похоже на спам — переформулируйте 🙂", reason: spP.reason },
        { status: 400 },
      );
    }
    const rateP = checkRate(`post:${me}`, POST_POLICY, { text });
    if (!rateP.ok) {
      return Response.json(
        { error: "Слишком часто постите. Передохните чуть-чуть.", reason: rateP.reason, retryAfterMs: rateP.retryAfterMs },
        { status: 429 },
      );
    }
    const id = "p_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    // TTL локальных постов: по умолчанию 24ч, null — бессрочно
    const ttlH = body.ttlHours === null ? null : Number(body.ttlHours) || 24;
    const expiresAt = ttlH ? new Date(Date.now() + ttlH * 3600000).toISOString() : null;
    await sql`INSERT INTO posts (id, author_id, author, mood, text, place, topic, cell, likes, status, expires_at)
      VALUES (${id}, ${me}, ${authorName}, ${body.mood ?? null}, ${text}, ${body.place ?? null}, ${body.topic ?? null}, ${body.cell ?? null}, 0, 'approved', ${expiresAt})`;
    return Response.json({
      ok: true,
      post: {
        id,
        author: authorName,
        mood: body.mood ?? null,
        text,
        place: body.place ?? null,
        topic: body.topic ?? null,
        cell: body.cell ?? null,
        likes: 0,
        reactions: {},
        ts: new Date().toISOString(),
        expiresAt,
        comments: [],
        reacted: false,
        myReaction: null,
      },
    });
  }

  if (action === "comment") {
    const postId = body.postId;
    const text = (body.text || "").toString().trim();
    if (!postId || !text) return Response.json({ error: "Нужны postId и text" }, { status: 400 });
    if (STOP.some((re) => re.test(text))) {
      return Response.json({ error: "Грубые слова — мягче 🤝" }, { status: 400 });
    }
    // Анти-спам комментариев. ДЕЙСТВУЕТ ДЛЯ ВСЕХ, включая премиум:
    // подписка даёт фичи, но не право спамить. На проде store → Redis.
    const sp = looksLikeSpam(text, COMMENT_POLICY);
    if (sp.spam) {
      return Response.json(
        { error: "Похоже на спам — давайте по-человечески 🙂", reason: sp.reason },
        { status: 400 },
      );
    }
    const rate = checkRate(`cmt:${me}`, COMMENT_POLICY, { text });
    if (!rate.ok) {
      const msg = rate.reason === "duplicate"
        ? "Этот комментарий вы уже отправляли."
        : rate.reason === "too_fast"
          ? "Слишком быстро — выдохните на секунду 🙂"
          : "Слишком много комментариев подряд. Передохните минутку.";
      return Response.json(
        { error: msg, reason: rate.reason, retryAfterMs: rate.retryAfterMs },
        { status: 429 },
      );
    }
    const r = await sql`INSERT INTO post_comments (post_id, author_id, author, text)
      VALUES (${postId}, ${me}, ${authorName}, ${text}) RETURNING id`;
    return Response.json({ ok: true, comment: { id: Number(r[0].id), a: authorName, t: text } });
  }

  if (action === "react") {
    const postId = body.postId;
    if (!postId) return Response.json({ error: "Нужен postId" }, { status: 400 });
    const reaction = REACTIONS.has(body.reaction) ? body.reaction : "heart";
    const rate = checkRate(`react:${me}:${postId}`, REACTION_POLICY);
    if (!rate.ok) {
      return Response.json(
        { error: "Слишком быстро — реакция уже учтена.", reason: rate.reason, retryAfterMs: rate.retryAfterMs },
        { status: 429 },
      );
    }
    const existing = await sql`SELECT reaction FROM post_reactions
      WHERE post_id = ${postId} AND user_id = ${me} LIMIT 1`;
    if (existing.length && (existing[0].reaction || "heart") === reaction) {
      await sql`DELETE FROM post_reactions WHERE post_id = ${postId} AND user_id = ${me}`;
      await sql`UPDATE posts SET likes = GREATEST(0, likes - 1) WHERE id = ${postId}`;
      const c = await reactionSummary(postId);
      return Response.json({ ok: true, reacted: false, myReaction: null, likes: c.likes, reactions: c.reactions });
    }
    if (existing.length) {
      await sql`UPDATE post_reactions SET reaction = ${reaction}
        WHERE post_id = ${postId} AND user_id = ${me}`;
      const c = await reactionSummary(postId);
      return Response.json({ ok: true, reacted: true, myReaction: reaction, likes: c.likes, reactions: c.reactions });
    }
    await sql`INSERT INTO post_reactions (post_id, user_id, reaction) VALUES (${postId}, ${me}, ${reaction})
      ON CONFLICT DO NOTHING`;
    await sql`UPDATE posts SET likes = likes + 1 WHERE id = ${postId}`;
    const c = await reactionSummary(postId);
    return Response.json({ ok: true, reacted: true, myReaction: reaction, likes: c.likes, reactions: c.reactions });
  }

  return Response.json({ error: "Неизвестное действие" }, { status: 400 });
}

async function reactionSummary(postId) {
  const rows = await sql`SELECT reaction, COUNT(*)::int AS count
    FROM post_reactions WHERE post_id = ${postId} GROUP BY reaction`;
  const reactions = {};
  rows.forEach((r) => {
    reactions[r.reaction || "heart"] = Number(r.count) || 0;
  });
  const likes = Object.values(reactions).reduce((sum, n) => sum + n, 0);
  await sql`UPDATE posts SET likes = ${likes} WHERE id = ${postId}`;
  return { likes, reactions };
}
