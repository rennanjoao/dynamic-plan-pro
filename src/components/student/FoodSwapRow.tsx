import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface FoodView {
  name: string;
  /** Peso como aparece na linha ("100 g (gramas)"). */
  weight: string;
  /** Peso curto para o seletor ("100 g"). */
  short: string;
  household: string | null;
  /** "média de 75 g" ao lado de uma medida digitada pelo coach (fatia, unidade…). */
  avg: string | null;
}

/**
 * Uma linha de alimento da dieta do aluno, com as trocas dele embaixo.
 *  - 1 troca: um botão pequeno "⇄ ou Macarrão · 110 g" troca direto.
 *  - várias trocas (frutas): "⇄ ou outra fruta · 6 opções" abre uma lista pequena na própria
 *    linha — sem tela por cima — e fecha ao escolher.
 */
export default function FoodSwapRow({
  anchorId, main, swaps, selected, onSelect, noun, colorClass,
}: {
  anchorId: string;
  main: FoodView;
  swaps: FoodView[];
  /** Índice da troca escolhida hoje; null = o alimento prescrito. */
  selected: number | null;
  onSelect: (index: number | null) => void;
  noun: string;
  colorClass: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = selected !== null && swaps[selected] ? swaps[selected] : main;
  const swapped = shown !== main;

  let label: string;
  if (swaps.length === 1) {
    label = swapped ? `voltar para ${main.name} · ${main.short}` : `ou ${swaps[0].name} · ${swaps[0].short}`;
  } else {
    label = swapped ? "trocar de novo" : `ou outra ${noun} · ${swaps.length} opções`;
  }

  const onChip = () => {
    if (swaps.length === 1) onSelect(swapped ? null : 0);
    else setOpen((v) => !v);
  };
  const pick = (idx: number | null) => { onSelect(idx); setOpen(false); };

  return (
    <li id={anchorId}>
      <div className="flex items-baseline justify-between gap-3 px-1">
        <span className="text-sm leading-snug text-foreground/90 break-words min-w-0 flex-1">
          {shown.name}
          {swapped && (
            <span className="ml-2 inline-block rounded-full border border-amber-500/50 bg-amber-500/10 px-2 py-px align-middle text-[10px] font-bold uppercase tracking-wide text-amber-500">
              trocado
            </span>
          )}
        </span>
        {shown.weight && (
          <span className={cn("text-xs tabular-nums shrink-0 font-bold text-right", colorClass)}>
            {shown.weight}
            {shown.household && (
              <span className="block text-[11px] font-medium text-muted-foreground" data-testid="household-approx">{shown.household}</span>
            )}
            {shown.avg && (
              <span className="block text-[11px] font-medium text-muted-foreground" data-testid="unit-average">{shown.avg}</span>
            )}
          </span>
        )}
      </div>

      {swaps.length > 0 && (
        <div className="ml-4 pl-2.5 border-l-2 border-dashed border-amber-500/40">
          <button
            type="button"
            onClick={onChip}
            aria-expanded={swaps.length > 1 ? open : undefined}
            className="inline-flex min-h-[40px] items-center gap-1.5 py-1 text-left text-[12px] font-semibold text-amber-500 active:opacity-70"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="break-words">{label}</span>
          </button>
          {swaps.length > 1 && open && (
            <div role="group" aria-label="Trocar por" className="flex flex-wrap gap-1.5 pb-2">
              {[{ view: main, idx: null as number | null }, ...swaps.map((view, idx) => ({ view, idx }))].map(({ view, idx }) => {
                const active = idx === selected;
                return (
                  <button
                    key={idx === null ? "main" : idx}
                    type="button"
                    aria-pressed={active}
                    onClick={() => pick(idx)}
                    className={cn(
                      "min-h-[40px] rounded-full border px-3 py-1 text-left text-[12px] leading-tight transition-colors",
                      active
                        ? "border-primary bg-primary/10 font-bold text-foreground"
                        : "border-white/10 bg-white/[0.03] text-foreground/80 hover:border-white/25",
                    )}
                  >
                    {view.name}
                    {view.short ? <>{" "}<span className="tabular-nums font-bold text-muted-foreground">· {view.short}</span></> : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
