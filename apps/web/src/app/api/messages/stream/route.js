// Realtime-канал чата через Server-Sent Events (SSE).
// Сервер держит одно соединение и пушит тред ТОЛЬКО при реальном
// изменении (новое сообщение / редактирование / удаление) — дешёвая signature-
// выборка (MAX id, MAX edited_at, COUNT) вместо слепого опроса всего треда.
// EventSource на клиенте сам переподключается; соединение живёт ограниченно
// (MAX_MS), чтобы serverless-функция не висела вечно.
// Референс паттерна: Next.js App Router SSE через ReadableStream + text/event-stream.
// На миллионы: эту DB-signature-подписку заменяют на Redis/Centrifugo pub-sub
// (инфра-апгрейд, контракт клиента не меняется).
import sql from "@/app/api/utils/sql";
import { getUserId } from "@/app/api/utils/session";
import { isHiddenForUser } from "@/lib/messageActions";

export const dynamic = "force-dynamic";

const POLL_MS = 1500; // частота серверной проверки изменений
const MAX_MS = 50000; // потом EventSource переподключится сам

async function isParticipant(matchId, me) {
  const r = await sql`SELECT 1 FROM matches
    WHERE id = ${matchId} AND (user_a = ${me} OR user_b = ${me}) LIMIT 1`;
  return r.length > 0;
}

async function loadThreadFor(matchId, me) {
  const rows = await sql`SELECT id, sender_id, text, kind, media_url,
      duration_ms, edited_at, deleted_for_all, deleted_for, created_at
    FROM messages WHERE match_id = ${matchId}
    ORDER BY created_at ASC LIMIT 500`;
  return rows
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
}

// Дешёвая подпись состояния треда: меняется при новом сообщении (MAX id),
// редактировании (MAX edited_at) и удалении/вставке (COUNT).
async function threadSignature(matchId) {
  const r = await sql`SELECT COALESCE(MAX(id), 0) AS maxid,
      COALESCE(EXTRACT(EPOCH FROM MAX(edited_at)), 0) AS maxedit,
      COUNT(*) AS cnt
    FROM messages WHERE match_id = ${matchId}`;
  const row = r[0] || {};
  return `${row.maxid || 0}:${row.maxedit || 0}:${row.cnt || 0}`;
}

export async function GET(request) {
  const me = await getUserId(request);
  if (!me) return new Response("unauthorized", { status: 401 });
  const url = new URL(request.url);
  const matchId = url.searchParams.get("matchId");
  if (!matchId) return new Response("matchId required", { status: 400 });
  if (!(await isParticipant(matchId, me))) {
    return new Response("forbidden", { status: 403 });
  }

  const encoder = new TextEncoder();
  let lastSig = null;
  let timer = null;
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event, data) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
            ),
          );
        } catch {
          /* потребитель отвалился */
        }
      };
      const cleanup = () => {
        if (closed) return;
        closed = true;
        if (timer) clearTimeout(timer);
        try {
          controller.close();
        } catch {
          /* noop */
        }
      };

      const startedAt = Date.now();
      const tick = async () => {
        if (closed) return;
        try {
          const sig = await threadSignature(matchId);
          if (sig !== lastSig) {
            lastSig = sig;
            const messages = await loadThreadFor(matchId, me);
            send("thread", { messages });
          } else {
            send("ping", { t: Date.now() }); // keep-alive
          }
        } catch {
          send("warn", { error: "poll failed" });
        }
        if (Date.now() - startedAt > MAX_MS) {
          cleanup();
          return;
        }
        timer = setTimeout(tick, POLL_MS);
      };

      // Сразу отдаём текущий тред, чтобы клиент не ждал первый тик.
      send("ready", { t: Date.now() });
      if (request.signal) {
        request.signal.addEventListener("abort", cleanup);
      }
      tick();
    },
    cancel() {
      closed = true;
      if (timer) clearTimeout(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
