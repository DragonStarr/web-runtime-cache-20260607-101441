// Обрезка аудио (гс) по диапазону [startSec, endSec] без сторонних библиотек.
// Чистая математика границ вынесена отдельно и покрыта тестами;
// декод/энкод используют WebAudio в браузере.

// Границы сэмплов для обрезки. Клампим в [0, length] и гарантируем start <= end.
export function sampleBounds(length, sampleRate, startSec, endSec) {
  const total = Math.max(0, Math.floor(length));
  const sr = sampleRate > 0 ? sampleRate : 1;
  let start = Math.floor((Number(startSec) || 0) * sr);
  let end =
    endSec == null || !Number.isFinite(Number(endSec))
      ? total
      : Math.ceil(Number(endSec) * sr);
  start = Math.min(Math.max(0, start), total);
  end = Math.min(Math.max(0, end), total);
  if (end < start) end = start;
  return { start, end, count: end - start };
}

// PCM Float32 -> WAV (16-bit) Blob. Классический copy-paste энкодер.
export function encodeWav(channelData, sampleRate) {
  const channels = channelData.length;
  const frames = channels > 0 ? channelData[0].length : 0;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (off, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let ch = 0; ch < channels; ch++) {
      let s = Math.max(-1, Math.min(1, channelData[ch][i]));
      s = s < 0 ? s * 0x8000 : s * 0x7fff;
      view.setInt16(offset, s, true);
      offset += 2;
    }
  }
  return new Blob([view], { type: "audio/wav" });
}

// Обрезать Blob аудио по диапазону (браузер). Возвращает новый WAV-Blob.
export async function trimAudioBlob(blob, startSec, endSec) {
  const Ctx =
    typeof window !== "undefined" &&
    (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return blob; // нет WebAudio — отдаём как есть
  const arrayBuf = await blob.arrayBuffer();
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
    const { start, count } = sampleBounds(
      decoded.length,
      decoded.sampleRate,
      startSec,
      endSec,
    );
    const channels = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
      channels.push(decoded.getChannelData(ch).slice(start, start + count));
    }
    return encodeWav(channels, decoded.sampleRate);
  } catch {
    return blob;
  } finally {
    if (ctx.close) ctx.close();
  }
}
