/**
 * Caixas de texto que crescem com o texto e podem abrir em tela grande.
 * - AutoGrowTextarea: aumenta a altura conforme o coach escreve (até maxHeight,
 *   depois rola), e acompanha mudança de largura (girar o celular etc.).
 * - ExpandableTextarea: o mesmo + botão "Ampliar" que abre o texto numa janela
 *   grande, para escrever/revisar textos longos (diretrizes, nota do aluno).
 * Corretor ortográfico do navegador ligado (português, pelo lang="pt-BR").
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Maximize2 } from "lucide-react";
import { Textarea, type TextareaProps } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const AutoGrowTextarea = forwardRef<HTMLTextAreaElement, TextareaProps & { maxHeight?: number }>(
  ({ className, maxHeight = 360, value, ...props }, outerRef) => {
    const ref = useRef<HTMLTextAreaElement>(null);
    useImperativeHandle(outerRef, () => ref.current as HTMLTextAreaElement);
    const fit = useCallback(() => {
      const el = ref.current;
      if (!el) return;
      el.style.height = "auto";
      const h = Math.min(el.scrollHeight + 2, maxHeight);
      el.style.height = `${h}px`;
      el.style.overflowY = el.scrollHeight + 2 > maxHeight ? "auto" : "hidden";
    }, [maxHeight]);
    useLayoutEffect(fit, [value, fit]);
    useEffect(() => {
      const el = ref.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      let width = el.clientWidth;
      const ro = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } });
      ro.observe(el);
      return () => ro.disconnect();
    }, [fit]);
    return <Textarea ref={ref} value={value} className={cn("resize-none", className)} {...props} />;
  },
);
AutoGrowTextarea.displayName = "AutoGrowTextarea";

export function ExpandableTextarea({
  value, onChange, title, placeholder, className, maxHeight, "aria-label": ariaLabel, ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  /** Título da janela ampliada (ex.: "Diretrizes de treino"). */
  title: string;
  placeholder?: string;
  className?: string;
  maxHeight?: number;
  "aria-label"?: string;
} & Omit<TextareaProps, "value" | "onChange" | "title">) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <AutoGrowTextarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? title}
        maxHeight={maxHeight}
        className={cn("pr-9", className)}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="absolute right-1.5 bottom-1.5 inline-flex h-7 w-7 items-center justify-center rounded-md bg-background/80 text-muted-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Ampliar: ${title}`}
        title="Ampliar"
        data-testid="expand-textarea"
      >
        <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl w-[96vw]" data-testid="expanded-textarea-dialog">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="sr-only">Editar o texto em tela grande</DialogDescription>
          </DialogHeader>
          <Textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={ariaLabel ?? title}
            autoFocus
            className="h-[62vh] text-base leading-relaxed resize-none"
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground tabular-nums">{value.length} caracteres</span>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>Pronto</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
