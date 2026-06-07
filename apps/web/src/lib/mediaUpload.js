// Загрузка медиа чата (гс/кружок) в хранилище.
// SEAM: в проде — S3/R2/Telegram file API через /api/media. Без сконфигурированного
// хранилища честно деградируем в локальный object URL (работает в текущей сессии
// для прослушивания/превью), помечая persisted=false.
import { api } from "./api";

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error || new Error("read error"));
    fr.readAsDataURL(blob);
  });
}

export async function uploadChatMedia(blob, kind) {
  if (!blob) return { ok: false, error: "Нет данных записи" };
  // 1) Пытаемся залить на бэкенд (если развёрнуто хранилище).
  try {
    const dataUrl = await blobToDataUrl(blob);
    const r = await api.uploadMedia({
      kind,
      dataUrl,
      size: blob.size,
      type: blob.type,
    });
    if (r?.ok && r.url) return { ok: true, url: r.url, persisted: true };
  } catch {
    // падаем в локальный режим ниже
  }
  // 2) Локальный object URL (только текущая сессия).
  const url =
    typeof URL !== "undefined" && URL.createObjectURL
      ? URL.createObjectURL(blob)
      : null;
  return { ok: !!url, url, persisted: false, local: true };
}
