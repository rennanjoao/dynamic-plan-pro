// src/components/student/AnnouncementFollowUpDialog.tsx
// Pergunta curta, na 2ª entrada depois de uma novidade: "facilitou ou dificultou a sua compreensão?".
//
// Componente controlado e "burro" (como o WhatsNewDialog): não decide quando aparece nem grava
// nada; quem faz isso é o WhatsNewHost. Drawer no celular, Dialog no desktop, mesma estrutura de
// área rolável + rodapé fixo do restante das Novidades.

import { useState } from "react";
import { MessageCircleQuestion, Minus, ThumbsDown, ThumbsUp, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { FEEDBACK_LABELS, MAX_FEEDBACK_COMMENT, type FeedbackAnswer } from "@/lib/announcementFollowUp";

const CHOICES: ReadonlyArray<{ value: FeedbackAnswer; Icon: LucideIcon }> = [
  { value: "easier", Icon: ThumbsUp },
  { value: "same", Icon: Minus },
  { value: "harder", Icon: ThumbsDown },
];

interface Props {
  open: boolean;
  /** Título (interno) da novidade sobre a qual perguntamos. */
  title: string;
  /** Grava a resposta; lança se falhar (a tela avisa e deixa tentar de novo). */
  onSubmit: (answer: FeedbackAnswer, comment: string | null) => Promise<void>;
  onClose: () => void;
}

type Status = "idle" | "sending" | "sent" | "error";

function FollowUpBody({ title, onSubmit, onClose }: Omit<Props, "open">) {
  const [answer, setAnswer] = useState<FeedbackAnswer | null>(null);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  const send = async () => {
    if (!answer || status === "sending") return;
    setStatus("sending");
    try {
      await onSubmit(answer, comment.trim() || null);
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  };

  if (status === "sent") {
    return (
      <div className="flex flex-col min-h-0 flex-1">
        <div className="flex-1 px-6 pb-4 text-center space-y-1.5" role="status">
          <p className="text-base font-semibold">Obrigado!</p>
          <p className="text-sm text-muted-foreground">Sua resposta ajuda a deixar o app mais fácil de entender.</p>
        </div>
        <div className="shrink-0 border-t border-border/60 px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button className="w-full" onClick={onClose}>Fechar</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-4 space-y-4">
        <p className="text-sm text-muted-foreground text-center leading-relaxed">
          Sobre a novidade “{title}”: ela <strong className="text-foreground">facilitou</strong> ou{" "}
          <strong className="text-foreground">dificultou</strong> a sua compreensão?
        </p>

        <div role="radiogroup" aria-label="Sua resposta" className="grid grid-cols-3 gap-2">
          {CHOICES.map(({ value, Icon }) => {
            const on = answer === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setAnswer(value)}
                className={cn(
                  "flex flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 min-h-[76px] text-xs font-semibold transition-colors",
                  on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                {FEEDBACK_LABELS[value]}
              </button>
            );
          })}
        </div>

        {answer && (
          <div className="space-y-1.5">
            <Label htmlFor="followup-comment" className="text-xs">
              {answer === "harder" ? "O que ficou difícil de entender? (opcional)" : "Quer deixar um comentário? (opcional)"}
            </Label>
            <Textarea
              id="followup-comment"
              value={comment}
              rows={3}
              maxLength={MAX_FEEDBACK_COMMENT}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>
        )}

        {status === "error" && (
          <p role="alert" className="text-sm text-destructive text-center">
            Não consegui enviar agora. Confira a internet e toque em Enviar de novo.
          </p>
        )}
      </div>

      <div className="shrink-0 border-t border-border/60 px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex gap-2">
        <Button variant="ghost" className="flex-1" onClick={onClose}>Agora não</Button>
        <Button className="flex-1" disabled={!answer || status === "sending"} onClick={send}>
          {status === "sending" ? "Enviando…" : "Enviar"}
        </Button>
      </div>
    </div>
  );
}

export function AnnouncementFollowUpDialog({ open, title, onSubmit, onClose }: Props) {
  const isMobile = useIsMobile();
  const heading = "Sua opinião conta";
  const description = "Pergunta rápida sobre a novidade que você viu.";

  const badge = (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-[11px] font-semibold">
      <MessageCircleQuestion className="w-3 h-3" aria-hidden="true" />
      Pergunta rápida
    </span>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
        <DrawerContent className="max-h-[85dvh] flex flex-col">
          <DrawerHeader className="shrink-0 items-center text-center gap-1.5">
            {badge}
            <DrawerTitle>{heading}</DrawerTitle>
            <DrawerDescription className="sr-only">{description}</DrawerDescription>
          </DrawerHeader>
          <FollowUpBody title={title} onSubmit={onSubmit} onClose={onClose} />
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[85dvh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="shrink-0 items-center text-center space-y-1.5 px-6 pt-6 pb-2">
          {badge}
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription className="sr-only">{description}</DialogDescription>
        </DialogHeader>
        <FollowUpBody title={title} onSubmit={onSubmit} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

export default AnnouncementFollowUpDialog;
