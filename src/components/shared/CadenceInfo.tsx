/**
 * Cadência para o aluno: valor curto ("2120") + bolinha ⓘ que explica com os
 * números daquele exercício ("2 s descendo o peso · 1 s parado com o peso
 * embaixo · 2 s subindo o peso · sem pausa em cima").
 */
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { explainCadence, formatCadence } from "@/lib/cadence";

function Line({ text }: { text: string }) {
  const m = text.match(/^(\d+(?:,\d)?(?: a \d+(?:,\d)?)? s)(.*)$/);
  return m ? <><b className="text-foreground tabular-nums">{m[1]}</b>{m[2]}</> : <>{text}</>;
}

export function CadenceInfoButton({ value, className, side = "top" }: { value: string | null | undefined; className?: string; side?: "top" | "bottom" }) {
  const raw = String(value ?? "").trim();
  const code = formatCadence(raw);
  const info = explainCadence(raw);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn("text-muted-foreground hover:text-primary inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full", className)}
          aria-label={raw ? `Como fazer a cadência ${code}` : "O que é cadência"}
          data-testid="cadence-info"
        >
          <Info className="w-3 h-3" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent side={side} className="w-[250px] p-3 space-y-2" data-testid="cadence-explanation">
        <p className="text-xs font-bold text-foreground">
          Cadência{raw && <span className="ml-1 text-primary tabular-nums tracking-wider">{code}</span>}
        </p>
        {info && info.lines.length > 0 ? (
          <>
            <ol className="space-y-1">
              {info.lines.map((l, i) => (
                <li key={i} className="flex gap-2 text-[12px] leading-snug text-muted-foreground">
                  <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[9px] font-bold text-primary" aria-hidden="true">{i + 1}</span>
                  <span><Line text={l} /></span>
                </li>
              ))}
            </ol>
            {info.secondsPerRep !== null && (
              <p className="text-[11px] text-foreground">Cada repetição leva cerca de <b className="tabular-nums">{String(info.secondsPerRep).replace(".", ",")} s</b>.</p>
            )}
            <p className="text-[10px] leading-snug text-muted-foreground border-t border-border/50 pt-1.5">
              Descer o peso é a volta controlada da carga. Na puxada e na remada, é quando o braço volta à posição inicial.
            </p>
          </>
        ) : (
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Velocidade de cada repetição, em segundos, nesta ordem: descendo o peso · parado embaixo · subindo o peso · parado em cima.
            Ex.: <b className="text-foreground">2120</b> = 2 s descendo, 1 s parado embaixo, 2 s subindo, sem pausa em cima.
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default CadenceInfoButton;
