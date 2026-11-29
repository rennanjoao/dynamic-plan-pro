import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { TUTORIAL_VIDEOS, type TutorialKey } from "@/lib/tutorialVideos";

interface Props {
  video: TutorialKey | null;
  onClose: () => void;
  /** Texto acima do vídeo (ex.: boas-vindas no primeiro acesso). */
  intro?: string;
  closeLabel?: string;
}

export const PLAYBACK_RATES = [1, 1.25, 1.5, 2] as const;
const RATE_KEY = "tutorial_video_rate";

function readRate(): number {
  try {
    const v = Number(localStorage.getItem(RATE_KEY));
    return (PLAYBACK_RATES as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

const rateLabel = (r: number) => `${String(r).replace(".", ",")}x`;

/** Player do vídeo-tutorial (vertical, pensado para o celular), com opção de acelerar. */
export default function TutorialVideoDialog({ video, onClose, intro, closeLabel = "Fechar" }: Props) {
  const v = video ? TUTORIAL_VIDEOS[video] : null;
  const ref = useRef<HTMLVideoElement>(null);
  const [rate, setRate] = useState<number>(readRate);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = rate;
  }, [rate, v?.src]);

  const pick = (r: number) => {
    setRate(r);
    try { localStorage.setItem(RATE_KEY, String(r)); } catch { /* noop */ }
  };

  return (
    <Dialog open={!!v} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[420px] w-[calc(100vw-1.5rem)] p-4 gap-3 max-h-[96dvh] overflow-y-auto">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle>{v?.title}</DialogTitle>
          <DialogDescription>{intro ?? v?.subtitle}</DialogDescription>
        </DialogHeader>
        {v && (
          <video
            ref={ref}
            key={v.src}
            src={v.src}
            controls
            autoPlay
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => { e.currentTarget.playbackRate = rate; }}
            className="w-full max-h-[66dvh] rounded-xl bg-black object-contain"
            data-testid="tutorial-video"
          />
        )}
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Velocidade do vídeo">
          <span className="text-xs text-muted-foreground mr-1">Velocidade</span>
          {PLAYBACK_RATES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={rate === r}
              onClick={() => pick(r)}
              className={cn(
                "flex-1 h-8 rounded-lg border text-xs font-semibold transition-colors",
                rate === r ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {rateLabel(r)}
            </button>
          ))}
        </div>
        <Button variant="outline" className="w-full" onClick={onClose}>{closeLabel}</Button>
      </DialogContent>
    </Dialog>
  );
}
