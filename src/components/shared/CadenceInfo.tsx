/**
 * Cadência para o aluno: valor curto ("2120"), uma observação curta embaixo ("Movimento mais lento")
 * e a bolinha ⓘ que explica com os números daquele exercício ("2 s descendo o peso · 1 s parado com o
 * peso embaixo · 2 s subindo o peso · sem pausa em cima"), por que aquele ritmo funciona e como contar.
 * Textos e regras: src/lib/cadence.ts.
 */
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { cadenceInsight, explainCadence, formatCadence } from "@/lib/cadence";

function Line({ text }: { text: string }) {
  const m = text.match(/^(\d+(?:,\d)?(?: a \d+(?:,\d)?)? s)(.*)$/);
  return m ? <><b className="text-foreground tabular-nums">{m[1]}</b>{m[2]}</> : <>{text}</>;
}

/**
 * Observação curta embaixo da cadência: "Subida explosiva, descida controlada", "Movimento mais lento"
 * ou "Movimento mais rápido". Sem observação para aquela cadência, não mostra nada.
 * `withCode` antepõe o valor ("2010 · …") para quando a observação fica longe do número.
 */
export function CadenceNote({ value, withCode = false, className }: { value: string | null | undefined; withCode?: boolean; className?: string }) {
  const insight = cadenceInsight(value);
  if (!insight) return null;
  return (
    <p className={cn("text-[11px] leading-tight text-muted-foreground", className)} data-testid="cadence-note" data-kind={insight.kind}>
      {withCode && <span className="tabular-nums tracking-wider text-foreground/80">{formatCadence(value)} · </span>}
      {insight.note}
    </p>
  );
}

export function CadenceInfoButton({ value, className, side = "top" }: { value: string | null | undefined; className?: string; side?: "top" | "bottom" }) {
  const raw = String(value ?? "").trim();
  const code = formatCadence(raw);
  const info = explainCadence(raw);
  const insight = cadenceInsight(raw);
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
      <PopoverContent side={side} className="w-[280px] max-w-[calc(100vw-2rem)] max-h-[min(80vh,540px)] overflow-y-auto p-3 space-y-2" data-testid="cadence-explanation">
        <p className="text-xs font-bold text-foreground">
          Cadência{raw && <span className="ml-1 text-primary tabular-nums tracking-wider">{code}</span>}
        </p>
        {insight && (
          <p className="rounded-md bg-primary/10 px-2 py-1 text-[12px] font-semibold leading-snug text-primary" data-testid="cadence-explanation-note">
            {insight.profile ? `${insight.profile.name} · ` : ""}{insight.note}
          </p>
        )}
        {info && info.lines.length > 0 ? (
          <>
            <p className="text-[11px] leading-snug text-muted-foreground">
              Os números sempre seguem esta ordem: <b className="text-foreground">descer</b> · <b className="text-foreground">parar embaixo</b> · <b className="text-foreground">subir</b> · <b className="text-foreground">parar em cima</b>. O zero quer dizer sem pausa.
            </p>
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
            {insight && (
              <div className="border-t border-border/50 pt-1.5" data-testid="cadence-explanation-why">
                <p className="text-[11px] font-bold text-foreground">{insight.profile ? "Por que funciona bem" : "Como é esse ritmo"}</p>
                <p className="text-[11px] leading-snug text-muted-foreground">{insight.why}</p>
              </div>
            )}
            <div className="border-t border-border/50 pt-1.5 space-y-1">
              <p className="text-[11px] leading-snug text-muted-foreground">
                <b className="text-foreground">Dica:</b> conte os segundos de cabeça ("um… dois…") em cada fase. O ritmo é parte do exercício: se perder o controle, diminua a carga.
              </p>
              <p className="text-[10px] leading-snug text-muted-foreground">
                Descer o peso é a volta controlada da carga. Na puxada e na remada, é quando o braço volta à posição inicial.
              </p>
            </div>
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
