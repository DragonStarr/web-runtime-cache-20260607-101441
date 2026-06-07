import { useEffect, useRef, useState } from "react";
import { C } from "../lib/theme";
import { Mic, Video, Pause, Play, Square, X } from "lucide-react";
import { trimAudioBlob } from "../lib/audioTrim";
import { uploadChatMedia } from "../lib/mediaUpload";

// Запись голосового (voice) или видео-кружка (circle) как в Telegram:
//   • пауза/продолжение в любой момент (MediaRecorder.pause/resume)
//   • предпрослушивание перед отправкой
//   • обрезка по диапазону (для гс — реальная через WebAudio)
const MAX_SEC = { voice: 300, circle: 60 };

function fmt(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ":" + r.toString().padStart(2, "0");
}

export default function MediaComposer({ mode, onClose, onSend }) {
  const [phase, setPhase] = useState("idle"); // idle|recording|paused|preview|sending
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState(null);
  const [blobUrl, setBlobUrl] = useState(null);
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [err, setErr] = useState(null);

  const recRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const liveVideoRef = useRef(null);

  const isCircle = mode === "circle";

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };
  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopTimer();
      stopStream();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tick = () => {
    timerRef.current = setInterval(() => {
      setElapsed((e) => {
        const next = +(e + 0.1).toFixed(1);
        if (next >= MAX_SEC[mode]) stop();
        return next;
      });
    }, 100);
  };

  const start = async () => {
    setErr(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setErr("Запись недоступна в этом окружении");
      return;
    }
    try {
      const constraints = isCircle
        ? { audio: true, video: { facingMode: "user" } }
        : { audio: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (isCircle && liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        liveVideoRef.current.muted = true;
        liveVideoRef.current.play().catch(() => {});
      }
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const type = isCircle ? "video/webm" : rec.mimeType || "audio/webm";
        const b = new Blob(chunksRef.current, { type });
        const u = URL.createObjectURL(b);
        setBlob(b);
        setBlobUrl(u);
        setDuration(elapsed);
        setTrimEnd(elapsed);
        setPhase("preview");
        stopStream();
      };
      recRef.current = rec;
      rec.start();
      setElapsed(0);
      setPhase("recording");
      tick();
    } catch {
      setErr("Нет доступа к микрофону/камере");
    }
  };

  const pause = () => {
    if (recRef.current && recRef.current.state === "recording") {
      recRef.current.pause();
      stopTimer();
      setPhase("paused");
    }
  };
  const resume = () => {
    if (recRef.current && recRef.current.state === "paused") {
      recRef.current.resume();
      setPhase("recording");
      tick();
    }
  };
  const stop = () => {
    stopTimer();
    setDuration(elapsed);
    if (recRef.current && recRef.current.state !== "inactive") {
      recRef.current.stop();
    }
  };

  const reset = () => {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    setBlob(null);
    setBlobUrl(null);
    setElapsed(0);
    setDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
    setPhase("idle");
  };

  const finalize = async () => {
    if (!blob) return;
    setPhase("sending");
    try {
      let out = blob;
      if (!isCircle) {
        out = await trimAudioBlob(blob, trimStart, trimEnd);
      }
      const up = await uploadChatMedia(out, mode);
      if (!up.ok || !up.url) {
        setErr(up.error || "Не удалось подготовить запись");
        setPhase("preview");
        return;
      }
      onSend({
        kind: mode,
        mediaUrl: up.url,
        durationMs: Math.round(Math.max(0, trimEnd - trimStart) * 1000),
      });
      onClose();
    } catch {
      setErr("Ошибка при отправке");
      setPhase("preview");
    }
  };

  // Стили вынесены в переменные (JSX не должен содержать двойных фигурных скобок).
  const overlayStyle = { backgroundColor: "rgba(0,0,0,0.5)" };
  const sheetStyle = {
    backgroundColor: C.card,
    border: "1px solid " + C.hairline,
  };
  const titleStyle = { color: C.text };
  const mediaRing = { border: "2px solid " + C.warm };
  const labelStyle = { color: C.text2 };
  const noteStyle = { color: C.muted };
  const timerStyle = { color: C.text };
  const pausedStyle = { color: C.warning };
  const errStyle = { color: C.warning };
  const accentBtn = { backgroundColor: C.warm, color: "#0A0C12" };
  const secondaryBtn = { backgroundColor: C.surface, color: C.text };

  return (
    <div
      className="absolute inset-0 z-40 flex items-end"
      style={overlayStyle}
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-[24px] p-5 pb-8"
        style={sheetStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3
            className="font-manrope font-bold text-[17px] flex items-center gap-2"
            style={titleStyle}
          >
            {isCircle ? <Video size={18} /> : <Mic size={18} />}
            {isCircle ? "Видео-кружок" : "Голосовое"}
          </h3>
          <button onClick={onClose} aria-label="Закрыть">
            <X size={22} color={C.text2} />
          </button>
        </div>

        {isCircle && (phase === "recording" || phase === "paused") && (
          <div className="flex justify-center mb-4">
            <video
              ref={liveVideoRef}
              playsInline
              muted
              className="w-[180px] h-[180px] rounded-full object-cover"
              style={mediaRing}
            />
          </div>
        )}

        {phase === "preview" && blobUrl && (
          <div className="mb-4">
            {isCircle ? (
              <div className="flex justify-center">
                <video
                  src={blobUrl}
                  controls
                  playsInline
                  className="w-[200px] h-[200px] rounded-full object-cover"
                  style={mediaRing}
                />
              </div>
            ) : (
              <audio src={blobUrl} controls className="w-full" />
            )}
            <div className="mt-3">
              <p className="font-manrope text-[12px] mb-1" style={labelStyle}>
                Обрезка: {fmt(trimStart)} — {fmt(trimEnd)} (из {fmt(duration)})
              </p>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={trimStart}
                onChange={(e) =>
                  setTrimStart(Math.min(+e.target.value, trimEnd))
                }
                className="w-full"
              />
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={trimEnd}
                onChange={(e) =>
                  setTrimEnd(Math.max(+e.target.value, trimStart))
                }
                className="w-full"
              />
              {isCircle && (
                <p className="font-manrope text-[11px] mt-1" style={noteStyle}>
                  Точная кадровая обрезка видео — на сервере при деплое.
                </p>
              )}
            </div>
          </div>
        )}

        {(phase === "recording" || phase === "paused") && (
          <p
            className="font-manrope text-center text-[26px] font-bold mb-4"
            style={timerStyle}
          >
            {fmt(elapsed)}
            {phase === "paused" && <span style={pausedStyle}> · пауза</span>}
          </p>
        )}

        {err && (
          <p
            className="font-manrope text-[13px] text-center mb-3"
            style={errStyle}
          >
            {err}
          </p>
        )}

        <div className="flex items-center justify-center gap-3">
          {phase === "idle" && (
            <button
              onClick={start}
              className="px-6 h-[52px] rounded-full font-manrope font-semibold flex items-center gap-2"
              style={accentBtn}
            >
              {isCircle ? <Video size={20} /> : <Mic size={20} />}
              Начать запись
            </button>
          )}
          {phase === "recording" && (
            <>
              <button
                onClick={pause}
                className="w-[52px] h-[52px] rounded-full flex items-center justify-center"
                style={secondaryBtn}
                aria-label="Пауза"
              >
                <Pause size={22} />
              </button>
              <button
                onClick={stop}
                className="w-[52px] h-[52px] rounded-full flex items-center justify-center"
                style={accentBtn}
                aria-label="Стоп"
              >
                <Square size={20} />
              </button>
            </>
          )}
          {phase === "paused" && (
            <>
              <button
                onClick={resume}
                className="w-[52px] h-[52px] rounded-full flex items-center justify-center"
                style={accentBtn}
                aria-label="Продолжить"
              >
                <Play size={22} />
              </button>
              <button
                onClick={stop}
                className="w-[52px] h-[52px] rounded-full flex items-center justify-center"
                style={secondaryBtn}
                aria-label="Завершить"
              >
                <Square size={20} />
              </button>
            </>
          )}
          {phase === "preview" && (
            <>
              <button
                onClick={reset}
                className="px-5 h-[52px] rounded-full font-manrope font-semibold"
                style={secondaryBtn}
              >
                Заново
              </button>
              <button
                onClick={finalize}
                className="px-6 h-[52px] rounded-full font-manrope font-semibold"
                style={accentBtn}
              >
                Отправить
              </button>
            </>
          )}
          {phase === "sending" && (
            <p className="font-manrope" style={labelStyle}>
              Отправка…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
