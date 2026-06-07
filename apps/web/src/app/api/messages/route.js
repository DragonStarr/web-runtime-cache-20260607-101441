// Чат мэтча. Доступ только участникам мэтча.
//   GET    ?matchId           — история (без удалённых у себя/у всех)
//   POST   {matchId,text|mediaUrl,kind,durationMs} — отправка (text/sticker/voice/circle)
//   PATCH  {matchId,messageId,text}  — редактирование своего текстового сообщения
//   DELETE {matchId,messageId,scope:"me"|"all"} — удалить у себя / у всех
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { isUserBanned } from "@/app/api/utils/bans";
import { normalizeMessage } from "@/lib/messageKind";
import { isHiddenForUser, addHiddenFor } from "@/lib/messageActions";

async function isParticipant(matchId, me) {
  const r = await sql`SELECT 1 FROM matches
    WHERE id = ${matchId} AND (user_a = ${me} OR user_b = ${me}) LIMIT 1`;
  return r.length > 0;
}

export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ messages: [] });
  const url = new URL(request.url);
  const matchId = url.searchParams.get("matchId");
  if (!matchId)
    return Response.json({ error: "Нужен matchId" }, { status: 400 });
  if (!(await isParticipant(matchId, me))) {
    return Response.json({ error: "Нет доступа" }, { status: 403 });
  }
  const rows = await sql`SELECT id, sender_id, text, kind, media_url,
      duration_ms, edited_at, deleted_for_all, deleted_for, created_at
    FROM messages WHERE match_id = ${matchId}
    ORDER BY created_at ASC LIMIT 500`;
  const messages = rows
    // «Удалено у всех» и «удалено у себя» не показываем запросившему.
    .filter((m) => !isHiddenForUser(m, me))
    .map((m) => ({
      id: Number(m.id),
      from: m.sender_id === me ? "me" : "them",
      text: m.text,
      kind: m.kind || "text",
      mediaUrl: m.media_url || null,
      durationMs: m.duration_ms || 0,
      edited: !!m.edited_at,
      ts: m.created_at,
    }));
  return Response.json({ messages });
}

export async function POST(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  // Забаненный не может писать сообщения.
  if (await isUserBanned(me)) {
    return Response.json({ error: "Аккаунт заблокирован" }, { status: 403 });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { matchId } = body || {};
  if (!matchId) {
    return Response.json({ error: "Нужны matchId и text" }, { status: 400 });
  }
  const norm = normalizeMessage(body || {}, { env: process.env });
  if (!norm.ok) {
    return Response.json({ error: norm.error }, { status: 400 });
  }
  if (!(await isParticipant(matchId, me))) {
    return Response.json({ error: "Нет доступа" }, { status: 403 });
  }
  const r = await sql`INSERT INTO messages
      (match_id, sender_id, text, kind, media_url, duration_ms)
    VALUES (${matchId}, ${me}, ${norm.value}, ${norm.kind},
      ${norm.mediaUrl}, ${norm.durationMs})
    RETURNING id, created_at`;
  return Response.json({
    ok: true,
    message: {
      id: Number(r[0].id),
      from: "me",
      text: norm.value,
      kind: norm.kind,
      mediaUrl: norm.mediaUrl,
      durationMs: norm.durationMs,
      ts: r[0].created_at,
    },
  });
}

export async function PATCH(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { matchId, messageId, text } = body || {};
  if (!matchId || !messageId) {
    return Response.json(
      { error: "Нужны matchId и messageId" },
      { status: 400 },
    );
  }
  if (!(await isParticipant(matchId, me))) {
    return Response.json({ error: "Нет доступа" }, { status: 403 });
  }
  const rows = await sql`SELECT id, sender_id, kind, deleted_for_all
    FROM messages WHERE id = ${messageId} AND match_id = ${matchId} LIMIT 1`;
  const row = rows[0];
  if (!row) return Response.json({ error: "Не найдено" }, { status: 404 });
  if (row.sender_id !== me) {
    return Response.json(
      { error: "Можно править только свои сообщения" },
      { status: 403 },
    );
  }
  if (row.deleted_for_all) {
    return Response.json({ error: "Сообщение удалено" }, { status: 400 });
  }
  const kind = row.kind || "text";
  if (kind !== "text" && kind !== "sticker") {
    return Response.json(
      { error: "Этот тип сообщения нельзя редактировать" },
      { status: 400 },
    );
  }
  const norm = normalizeMessage({ text, kind });
  if (!norm.ok) return Response.json({ error: norm.error }, { status: 400 });
  await sql`UPDATE messages SET text = ${norm.value}, edited_at = now()
    WHERE id = ${messageId}`;
  return Response.json({
    ok: true,
    message: { id: Number(messageId), text: norm.value, edited: true },
  });
}

export async function DELETE(request) {
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { matchId, messageId, scope } = body || {};
  if (!matchId || !messageId) {
    return Response.json(
      { error: "Нужны matchId и messageId" },
      { status: 400 },
    );
  }
  if (!(await isParticipant(matchId, me))) {
    return Response.json({ error: "Нет доступа" }, { status: 403 });
  }
  const rows = await sql`SELECT id, sender_id, deleted_for
    FROM messages WHERE id = ${messageId} AND match_id = ${matchId} LIMIT 1`;
  const row = rows[0];
  if (!row) return Response.json({ error: "Не найдено" }, { status: 404 });
  if (scope === "all") {
    if (row.sender_id !== me) {
      return Response.json(
        { error: "Удалить у всех можно только свои сообщения" },
        { status: 403 },
      );
    }
    await sql`UPDATE messages SET deleted_for_all = true WHERE id = ${messageId}`;
    return Response.json({ ok: true, scope: "all" });
  }
  // scope "me" (по умолчанию): прячем только у себя.
  const next = addHiddenFor(row.deleted_for, me);
  await sql`UPDATE messages SET deleted_for = ${next} WHERE id = ${messageId}`;
  return Response.json({ ok: true, scope: "me" });
}
