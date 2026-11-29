import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TUTORIAL_VIDEOS, type TutorialKey } from "@/lib/tutorialVideos";

interface Props {
  video: TutorialKey | null;
  onClose: () => void;
  /** Texto acima do vídeo (ex.: boas-vindas no primeiro acesso). */
  intro?: string;
  closeLabel?: string;
}

/** Player do vídeo-tutorial (vertical, pensado para o celular). */
export default function TutorialVideoDialog({ video, onClose, intro, closeLabel = "Fechar" }: Props) {
  const v = video ? TUTORIAL_VIDEOS[video] : null;
  return (
    <Dialog open={!!v} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-[420px] w-[calc(100vw-1.5rem)] p-4 gap-3 max-h-[96dvh] overflow-y-auto">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle>{v?.title}</DialogTitle>
          <DialogDescription>{intro ?? v?.subtitle}</DialogDescription>
        </DialogHeader>
        {v && (
          <video
            key={v.src}
            src={v.src}
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="w-full max-h-[72dvh] rounded-xl bg-black object-contain"
            data-testid="tutorial-video"
          />
        )}
        <Button variant="outline" className="w-full" onClick={onClose}>{closeLabel}</Button>
      </DialogContent>
    </Dialog>
  );
}
