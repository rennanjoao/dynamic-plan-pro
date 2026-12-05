/**
 * Gravação de áudio no navegador (microfone), com limite de tempo.
 * Para sozinho no limite. Libera o microfone ao parar ou ao sair da tela.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { pickRecorderMimeType } from "@/lib/exerciseAudio";

export type RecorderState = "idle" | "starting" | "recording" | "recorded" | "error";

export function useAudioRecorder(maxSeconds: number) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const startedAt = useRef(0);
  const urlRef = useRef<string | null>(null);
  urlRef.current = url;

  const releaseMic = () => {
    if (timerRef.current) { window.clearInterval(timerRef.current); timerRef.current = null; }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const clearTake = useCallback(() => {
    setBlob(null);
    setUrl((u) => { if (u) URL.revokeObjectURL(u); return null; });
    setSeconds(0);
  }, []);

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    clearTake();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setState("error");
      setError("Este navegador não grava áudio. Use o Chrome ou envie um arquivo de áudio.");
      return;
    }
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
      const mimeType = pickRecorderMimeType();
      const rec = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 64000 } : { audioBitsPerSecond: 64000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      rec.onstop = () => {
        releaseMic();
        const out = new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" });
        setSeconds(Math.min(maxSeconds, Math.round((Date.now() - startedAt.current) / 1000)));
        setBlob(out);
        setUrl(URL.createObjectURL(out));
        setState(out.size ? "recorded" : "error");
        if (!out.size) setError("O áudio ficou vazio. Grave de novo.");
      };
      recRef.current = rec;
      startedAt.current = Date.now();
      rec.start(1000);
      setState("recording");
      timerRef.current = window.setInterval(() => {
        const s = Math.floor((Date.now() - startedAt.current) / 1000);
        setSeconds(s);
        if (s >= maxSeconds) stop();
      }, 250);
    } catch (e) {
      releaseMic();
      setState("error");
      const name = (e as { name?: string })?.name;
      setError(name === "NotAllowedError" || name === "SecurityError"
        ? "O navegador bloqueou o microfone. Libere o acesso ao microfone (cadeado na barra de endereço) e tente de novo."
        : name === "NotFoundError"
          ? "Nenhum microfone encontrado neste aparelho."
          : "Não deu para começar a gravar. Tente de novo.");
    }
  }, [clearTake, maxSeconds, stop]);

  const reset = useCallback(() => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") { rec.onstop = null; rec.stop(); }
    releaseMic();
    clearTake();
    setError(null);
    setState("idle");
  }, [clearTake]);

  // Saiu da tela gravando: solta o microfone.
  useEffect(() => () => {
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") { rec.onstop = null; try { rec.stop(); } catch { /* já parado */ } }
    releaseMic();
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  return { state, seconds, blob, url, error, start, stop, reset };
}
