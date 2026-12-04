/**
 * WorkoutDurationChip — aviso curto de tempo médio do treino no construtor.
 * Atualiza a cada exercício, série, rep ou descanso digitado.
 */
import { Timer } from "lucide-react";
import { cardioMinutes, estimateWorkout, estimateWorkoutByWeek } from "@/lib/workoutDuration";
import type { PeriodizationLike } from "@/lib/prescriptionResolve";
import { cn } from "@/lib/utils";

interface Props {
  day: { key: string; exercises: Array<Record<string, unknown>> };
  periodization?: PeriodizationLike | null;
  cardio?: Array<{ duration?: string; workoutKey?: string; associationType?: string }>;
  /** Tempo máximo por treino que o aluno informou na anamnese. */
  sessionLimitMin?: number | null;
}

export function WorkoutDurationChip({ day, periodization, cardio = [], sessionLimitMin }: Props) {
  const periodOn = !!periodization?.enabled;
  const base = estimateWorkout(day.exercises);
  if (base.exercises === 0) return null;

  const weeks = periodOn ? estimateWorkoutByWeek(day, periodization) : null;
  const avgs = weeks ? weeks.map((w) => w.avgMinutes) : [base.avgMinutes];
  const longest = Math.max(...avgs);
  const cardioMin = cardio
    .filter((c) => (c.associationType ?? "workout") === "workout" && c.workoutKey === day.key)
    .reduce((a, c) => a + cardioMinutes(c.duration), 0);
  const total = longest + cardioMin;
  const over = !!sessionLimitMin && total > sessionLimitMin;

  const allSame = avgs.every((a) => a === avgs[0]);
  // Sem a notação "S1 ~60 · S2 ~50" (confundia com os campos): mostra a faixa e o detalhe fica na dica.
  const label = weeks && !allSame
    ? `~${Math.min(...avgs)}–${Math.max(...avgs)} min`
    : `~${avgs[0]} min`;
  const perWeek = weeks && !allSame ? avgs.map((a, i) => `semana ${i + 1}: ~${a} min`).join(", ") : null;
  const range = weeks ? null : `${base.minMinutes}–${base.maxMinutes} min`;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium",
        over
          ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
          : "border-border/60 bg-muted/40 text-foreground/80",
      )}
      title={[
        "Tempo médio estimado: séries × (execução + descanso) + montagem de cada exercício (terra, agachamento livre e supino com barra contam aquecimento e anilhas).",
        range ? `Faixa: ${range}.` : perWeek ? `Varia com a periodização (${perWeek}).` : "",
        cardioMin ? `Aeróbico: +${cardioMin} min.` : "",
        sessionLimitMin ? `O aluno tem até ${sessionLimitMin} min por treino.` : "",
      ].filter(Boolean).join(" ")}
      data-testid={`workout-duration-${day.key}`}
    >
      <Timer className="w-3 h-3" aria-hidden="true" />
      {label}
      {cardioMin > 0 && <span className="text-muted-foreground">+ {cardioMin} aeróbico</span>}
      {over && <span className="font-semibold">· acima dos {sessionLimitMin} min do aluno</span>}
    </span>
  );
}

export default WorkoutDurationChip;
