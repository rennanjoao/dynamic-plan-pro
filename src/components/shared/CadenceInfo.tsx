/**
 * Cadência para o aluno: o número ("2120") é tocável, e a bolinha ⓘ também. Os dois abrem um balão
 * pequeno com "Como executar" resumido (passos em uma frase + uma dica do tipo de movimento) e,
 * atrás de "Ver explicação completa", o detalhe: ordem dos números, segundos de cada fase, por que
 * aquele ritmo funciona e como contar. Nada disso ocupa espaço no quadro do exercício.
 * Textos e regras: src/lib/cadence.ts.
 */
import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { CADENCE_HOW, cadenceInsight, cadenceQuickSteps, explainCadence, formatCadence } from "@/lib/cadence";

function Line({ text }: { text: string }) {
  const m = text.match(/^(\d+(?:,\d)?(?: a \d+(?:,\d)?)? s)(.*)$/);
  return m ? <><b className="text-foreground tabular-nums">{m[1]}</b>{m[2]}</> : <>{text}</>;
}

/**
 * Observação curta ("Subida explosiva, descida controlada", "Movimento mais lento" ou "Movimento
 * mais rápido"). Usada onde há espaço de sobra (editor de periodização do coach); nas telas da
 * aluna ela vai dentro do balão, para não mudar o tamanho do quadro do exercício.
 */
export function CadenceNote({ value, className }: { value: string | null | undefined; className?: string }) {
  const insight = cadenceInsight(value);
  if (!insight) return null;
  return (
    // leading-tight por último: o tailwind-merge descarta o "leading" quando o chamador troca o tamanho do texto.
    <p className={cn("text-[11px] text-muted-foreground", className, "leading-tight")} data-testid="cadence-note" data-kind={insight.kind}>
      {insight.note}
    </p>
  );
}

function CadenceBalloon({ raw, side }: { raw: string; side: "top" | "bottom" }) {
  const [more, setMore] = useState(false);
  const code = formatCadence(raw);
  const info = explainCadence(raw);
  const insight = cadenceInsight(raw);
  const steps = cadenceQuickSteps(raw);
  return (
    // A altura máxima respeita o espaço que sobra na tela (variável do Radix): em celular baixo, a explicação completa
    // rola dentro do balão em vez de sair por cima da tela.
    <PopoverContent side={side} collisionPadding={8} className="w-[270px] max-w-[calc(100vw-2rem)] max-h-[min(80vh,540px,var(--radix-popover-content-available-height))] overflow-y-auto p-3 space-y-2" data-testid="cadence-explanation">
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
          <div className="space-y-0.5" data-testid="cadence-howto">
            <p className="text-[11px] font-bold text-foreground">Como executar</p>
            {steps && <p className="text-[12px] leading-snug text-foreground">{steps.replace(/(\d) s/g, "$1\u00a0s")}</p>}
            {insight && <p className="text-[11px] leading-snug text-muted-foreground">{CADENCE_HOW[insight.kind]}</p>}
          </div>

          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            aria-expanded={more}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            data-testid="cadence-more"
          >
            {more ? "Ocultar explicação completa" : "Ver explicação completa"}
            <ChevronDown className={cn("h-3 w-3 transition-transform motion-reduce:transition-none", more && "rotate-180")} aria-hidden="true" />
          </button>

          {more && (
            <div className="space-y-2 border-t border-border/50 pt-2" data-testid="cadence-details">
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
            </div>
          )}
        </>
      ) : (
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Velocidade de cada repetição, em segundos, nesta ordem: descendo o peso · parado embaixo · subindo o peso · parado em cima.
          Ex.: <b className="text-foreground">2120</b> = 2 s descendo, 1 s parado embaixo, 2 s subindo, sem pausa em cima.
        </p>
      )}
    </PopoverContent>
  );
}

/** Bolinha ⓘ: abre o balão da cadência. */
export function CadenceInfoButton({ value, className, side = "top" }: { value: string | null | undefined; className?: string; side?: "top" | "bottom" }) {
  const raw = String(value ?? "").trim();
  const code = formatCadence(raw);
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
      <CadenceBalloon raw={raw} side={side} />
    </Popover>
  );
}

/**
 * O próprio número da cadência ("2010") como botão: sublinhado pontilhado, mesmo tamanho e mesma
 * posição do texto de antes (o quadro do exercício não muda). Toque abre o mesmo balão da bolinha.
 */
export function CadenceValue({ value, className, side = "top" }: { value: string | null | undefined; className?: string; side?: "top" | "bottom" }) {
  const raw = String(value ?? "").trim();
  const code = formatCadence(raw);
  if (!raw) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn("cursor-pointer underline decoration-dotted decoration-primary/60 underline-offset-4 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm", className)}
          aria-label={`Como executar a cadência ${code}`}
          data-testid="cadence-value"
        >
          {code}
        </button>
      </PopoverTrigger>
      <CadenceBalloon raw={raw} side={side} />
    </Popover>
  );
}

export default CadenceInfoButton;
