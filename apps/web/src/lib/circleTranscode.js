// Видео-кружки (как TG video notes): спецификация + валидация перед загрузкой.
// Серверный транскод — SEAM к media-воркеру (ffmpeg/WebCodecs). Чистая часть тестируется.
// Референс: Telegram video notes (квадрат, ≤60с), ffmpeg crop=min(iw,ih)+scale, WebCodecs.
export const CIRCLE_SPEC = {
  maxDurationMs: 60_000,
  maxBytes: 12 * 1024 * 1024,
  targetSize: 400, // px, квадрат
  targetFps: 30,
  mime: ["video/mp4", "video/webm"],
};

// Валидация метаданных клипа перед загрузкой (длительность/размер/MIME).
export function validateCircleClip(meta, spec = CIRCLE_SPEC) {
  if (!meta || typeof meta !== "object") return { ok: false, errors: ["no_meta"] };
  const errors = [];
  if (meta.durationMs != null && meta.durationMs > spec.maxDurationMs)
    errors.push("too_long");
  if (meta.bytes != null && meta.bytes > spec.maxBytes) errors.push("too_big");
  if (meta.mime && !spec.mime.includes(meta.mime)) errors.push("bad_mime");
  return { ok: errors.length === 0, errors };
}

// Параметры квадратной кадровой обрезки по центру (для ffmpeg/WebCodecs).
export function squareCropParams(width, height, target = CIRCLE_SPEC.targetSize) {
  const w = Math.max(0, Number(width) || 0);
  const h = Math.max(0, Number(height) || 0);
  const side = Math.max(1, Math.min(w, h));
  const x = Math.max(0, Math.round((w - side) / 2));
  const y = Math.max(0, Math.round((h - side) / 2));
  return {
    side,
    x,
    y,
    target,
    filter: `crop=${side}:${side}:${x}:${y},scale=${target}:${target}`,
  };
}

// Дескриптор задачи для media-воркера (SEAM). Не выполняет транскод сам.
export function buildTranscodeJob(input, dims = {}, spec = CIRCLE_SPEC) {
  const crop = squareCropParams(dims.width, dims.height, spec.targetSize);
  return {
    type: "circle_transcode",
    input,
    output: { format: "mp4", size: spec.targetSize, fps: spec.targetFps },
    ffmpeg: [
      "-i",
      input,
      "-vf",
      crop.filter,
      "-r",
      String(spec.targetFps),
      "-movflags",
      "+faststart",
    ],
    crop,
  };
}
