// Загрузка медиа чата (гс/кружок) в постоянное хранилище.
// РЕАЛЬНЫЙ, dependency-free адаптер: при заданном MEDIA_UPLOAD_URL заливаем
// байты на любой S3/R2/Blob-совместимый upload-воркер и возвращаем постоянный url.
// Контракт воркера: POST JSON {kind, contentType, base64, owner} (+ Bearer
// MEDIA_UPLOAD_TOKEN) -> {url}. Без сконфигурированного хранилища честно
// отвечаем ok:false — клиент деградирует в локальный object URL (текущая сессия).
import { getUserId } from "@/app/api/utils/session";

const MAX_BYTES = 12 * 1024 * 1024; // 12 МБ потолок на гс/кружок

function uploadEndpoint() {
  return process.env.MEDIA_UPLOAD_URL || null;
}

// Разбор data URL: "data:audio/webm;base64,...." -> { contentType, base64, bytes }
function parseDataUrl(dataUrl) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(dataUrl || "");
  if (!m) return null;
  const contentType = m[1] || "application/octet-stream";
  const isBase64 = !!m[2];
  const raw = m[3] || "";
  if (!isBase64) return null; // принимаем только base64-полезную нагрузку
  let bytes;
  try {
    bytes = Buffer.from(raw, "base64").length;
  } catch {
    return null;
  }
  return { contentType, base64: raw, bytes };
}

export async function POST(request) {
  // Авторизация обязательна: раньше роут был анонимным (любой мог лить).
  const me = await getUserId(request);
  if (!me) return Response.json({ error: "Не авторизован" }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Некорректный запрос" }, { status: 400 });
  }
  const { kind, dataUrl, size } = body || {};
  if (kind !== "voice" && kind !== "circle") {
    return Response.json({ error: "Неверный тип медиа" }, { status: 400 });
  }
  if (!dataUrl || typeof dataUrl !== "string") {
    return Response.json({ error: "Нет данных" }, { status: 400 });
  }

  const parsed = parseDataUrl(dataUrl);
  if (!parsed) {
    return Response.json({ error: "Неверный формат данных" }, { status: 400 });
  }
  // Серверная проверка размера (клиенту не доверяем).
  const declared = Number(size) || 0;
  if (parsed.bytes > MAX_BYTES || declared > MAX_BYTES) {
    return Response.json({ error: "Файл слишком большой" }, { status: 413 });
  }

  const endpoint = uploadEndpoint();
  if (!endpoint) {
    // Инфра-гэп: хранилище не подключено. Не врём — клиент уйдёт в локальный режим.
    return Response.json({
      ok: false,
      configured: false,
      error: "media storage not configured",
    });
  }

  // Реальная заливка на upload-воркер (S3/R2/Blob presign и т.п.).
  try {
    const headers = { "Content-Type": "application/json" };
    if (process.env.MEDIA_UPLOAD_TOKEN) {
      headers.Authorization = `Bearer ${process.env.MEDIA_UPLOAD_TOKEN}`;
    }
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        kind,
        contentType: parsed.contentType,
        base64: parsed.base64,
        owner: me,
      }),
    });
    if (!res.ok) throw new Error(`upload ${res.status}`);
    const data = await res.json();
    const url = data?.url || data?.location || null;
    if (!url) throw new Error("upload response has no url");
    return Response.json({ ok: true, configured: true, url, persisted: true });
  } catch (e) {
    console.error("media upload error", String((e && e.message) || e));
    return Response.json(
      { ok: false, configured: true, error: "media upload failed" },
      { status: 502 },
    );
  }
}
