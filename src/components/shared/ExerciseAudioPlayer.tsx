/**
 * Botão para ouvir o áudio do coach de um exercício (coach e aluno).
 * Só busca o link assinado no primeiro toque; um áudio por vez na tela.
 */
import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatAudioTime, getExerciseAudioUrl } from "@/lib/exerciseAudio";

let playing: HTMLAudioElement | null = null;

export function ExerciseAudioPlayer({
  path, src, label = "Ouvir orientação do coach", tone = "default", className, testId = "exercise-audio-player",
}: {
  /** Caminho no bucket (o link é pedido na hora). */
  path?: string | null;
  /** Ou um link local já pronto (prévia da gravação). */
  src?: string | null;
  label?: string;
  tone?: "default" | "dark" | "compact";
  className?: string;
  testId?: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused" | "error">("idle");
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => () => {
    const a = audioRef.current;
    if (a) { a.pause(); if (playing === a) playing = null; }
  }, []);
  // Trocou o áudio (regravou): começa do zero.
  useEffect(() => {
    const a = audioRef.current;
    if (a) { a.pause(); if (playing === a) playing = null; }
    audioRef.current = null;
    setState("idle"); setTime(0); setDuration(0);
  }, [path, src]);

  if (!path && !src) return null;

  const ensureAudio = async (): Promise<HTMLAudioElement> => {
    if (audioRef.current) return audioRef.current;
    const url = src || (await getExerciseAudioUrl(path!));
    const a = new Audio(url);
    a.preload = "auto";
    a.addEventListener("timeupdate", () => setTime(a.currentTime));
    a.addEventListener("loadedmetadata", () => { if (Number.isFinite(a.duration)) setDuration(a.duration); });
    a.addEventListener("ended", () => { setState("paused"); setTime(0); a.currentTime = 0; });
    a.addEventListener("pause", () => setState((s) => (s === "playing" ? "paused" : s)));
    a.addEventListener("error", () => setState("error"));
    audioRef.current = a;
    return a;
  };

  const toggle = async () => {
    if (state === "playing") { audioRef.current?.pause(); return; }
    try {
      setState((s) => (s === "paused" ? s : "loading"));
      const a = await ensureAudio();
      if (playing && playing !== a) playing.pause();
      playing = a;
      await a.play();
      setState("playing");
    } catch {
      setState("error");
    }
  };

  const icon = state === "loading"
    ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
    : state === "playing"
      ? <Pause className="w-3.5 h-3.5" aria-hidden="true" />
      : <Play className="w-3.5 h-3.5" aria-hidden="true" />;
  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;
  const timeTxt = state === "playing" || state === "paused"
    ? `${formatAudioTime(time)}${duration ? ` / ${formatAudioTime(duration)}` : ""}`
    : duration ? formatAudioTime(duration) : "";

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "relative inline-flex items-center gap-1.5 overflow-hidden rounded-full border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.98]",
        tone === "dark"
          ? "border-primary/30 bg-primary/10 text-primary px-3 py-1.5 text-[11px] font-black uppercase tracking-wide"
          : tone === "compact"
            ? "border-primary/30 bg-primary/5 text-primary px-2 py-1 text-[11px] font-medium"
            : "border-primary/30 bg-primary/5 text-primary px-3 py-1.5 text-xs font-semibold hover:bg-primary/10",
        state === "error" && "border-destructive/40 text-destructive",
        className,
      )}
      aria-label={state === "playing" ? "Pausar áudio" : label}
      aria-pressed={state === "playing"}
      data-testid={testId}
      data-state={state}
    >
      {progress > 0 && (
        <span className="pointer-events-none absolute inset-y-0 left-0 bg-primary/15" style={{ width: `${progress}%` }} aria-hidden="true" />
      )}
      <span className="relative inline-flex items-center gap-1.5">
        {icon}
        <span>{state === "error" ? "Não deu para tocar o áudio" : label}</span>
        {timeTxt && <span className="tabular-nums opacity-80">{timeTxt}</span>}
      </span>
    </button>
  );
}

export default ExerciseAudioPlayer;
