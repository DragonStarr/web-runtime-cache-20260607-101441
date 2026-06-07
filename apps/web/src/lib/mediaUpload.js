// Загрузка медиа чата (гс/кружок) в хранилище.
// SEAM: в проде — S3/R2/Telegram file API через /api/media. Без сконфигурированного
// хранилища честно деградируем в локальный object URL (работает в текущей сессии
// для прослушивания/превью), помечая persisted=false.
import { api } from "./api.js";

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error || new Error("read error"));
    fr.readAsDataURL(blob);
  });
}

export function localMediaFallbackAllowed(isProduction) {
  return !isProduction;
}

export async function uploadChatMedia(
  blob,
  kind,
  { isProduction = import.meta.env?.PROD === true } = {},
) {
  if (!blob) return { ok: false, error: "Нет данных записи" };
  let uploadError = null;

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
    uploadError =
      r?.configured === false
        ? "Хранилище голосовых и кружков пока не подключено"
        : r?.error || "Не удалось загрузить запись";
  } catch (error) {
    uploadError =
      error?.data?.error || error?.message || "Не удалось загрузить запись";
  }

  // В боевой сборке временный blob: URL нельзя выдавать за отправленный файл:
  // он живёт только в текущей вкладке и не откроется у собеседника.
  if (!localMediaFallbackAllowed(isProduction)) {
    return {
      ok: false,
      persisted: false,
      requiresStorage: true,
      error: uploadError || "Не удалось сохранить запись",
    };
  }

  // 2) Локальный object URL (только текущая сессия).
  const url =
    typeof URL !== "undefined" && URL.createObjectURL
      ? URL.createObjectURL(blob)
      : null;
  return {
    ok: !!url,
    url,
    persisted: false,
    local: true,
    error: url ? null : uploadError || "Не удалось подготовить запись",
  };
}
