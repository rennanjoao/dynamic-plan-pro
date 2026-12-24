import { useState } from "react";
import { Loader2, Sparkles, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { TRIAGE_AREA_LABEL, type TriageItem } from "@/lib/checkinTriage";
import { Private } from "@/components/coach/PrivacyMode";

const VISIBLE = 5;

interface Props {
  items: TriageItem[];
  onJump: (field: string) => void;
  /** Presente quando ainda dá para a IA ler o texto deste check-in. */
  onReadWithAi?: () => void;
  readingAi?: boolean;
}

/** Faixa do topo do check-in: o que precisa de ação, do mais grave ao menos. */
export default function CheckinTriageBar({ items, onJump, onReadWithAi, readingAi }: Props) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, VISIBLE);
  const hidden = items.length - VISIBLE;
  const hiddenRed = items.slice(VISIBLE).filter((i) => i.severity === "alta").length;

  return (
    <section aria-label="Pontos de atenção" data-testid="checkin-triage" className="space-y-1.5 shrink-0">
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          Nenhum ponto de atenção neste check-in.
        </p>
      ) : (
        <ul className={cn("grid gap-1.5 lg:grid-cols-2", all && "max-h-[30vh] overflow-y-auto pr-1")}>
          {shown.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => item.field && onJump(item.field)}
                disabled={!item.field}
                data-severity={item.severity}
                className={cn(
                  "w-full h-full text-left rounded-lg border-l-4 border px-2.5 py-1 transition-colors",
                  item.severity === "alta"
                    ? "border-red-500/40 border-l-red-500 bg-red-500/10 enabled:hover:bg-red-500/20"
                    : "border-amber-500/30 border-l-amber-500 bg-amber-500/5 enabled:hover:bg-amber-500/15",
                )}
              >
                <span className="flex items-baseline gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">
                    {TRIAGE_AREA_LABEL[item.area]}
                  </span>
                  <span className="text-xs font-semibold text-foreground">{item.title}</span>
                </span>
                {item.quote && (
                  <span className="block text-[11px] text-muted-foreground line-clamp-2 lg:line-clamp-1">
                    <Private>{item.quote}</Private>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {(hidden > 0 || onReadWithAi) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {hidden > 0 && (
            <button type="button" onClick={() => setAll((v) => !v)} className="text-xs font-semibold text-primary py-1" data-testid="triage-more">
              {all ? "Mostrar menos" : `+ ${hidden} ponto${hidden === 1 ? "" : "s"} para ver${hiddenRed ? ` (${hiddenRed} vermelho${hiddenRed === 1 ? "" : "s"})` : ""}`}
            </button>
          )}
          {onReadWithAi && (
            <button type="button" onClick={onReadWithAi} disabled={readingAi} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-primary py-1" data-testid="triage-ai">
              {readingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Resumir o texto dela com IA
            </button>
          )}
        </div>
      )}
    </section>
  );
}
