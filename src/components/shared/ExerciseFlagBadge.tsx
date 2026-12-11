/**
 * Sinalização de esforço do exercício na escala RIR (RIR 2 verde, RIR 1 laranja, RIR 0 vermelho),
 * como a aluna vê.
 *
 * - `ExerciseFlagBadge`: selo colorido + em quais séries vale + uma explicação simples. Nas telas do
 *   plano (periodização, prévia do coach) e no Modo Treino (variant="dark"). Sem sinalização, nada.
 * - `ExerciseFlagReminder`: lembrete maior, só no Modo Treino, na série em que a sinalização vale.
 *
 * A cor nunca é a única pista: o nível está escrito ("RIR 0 · Falha muscular").
 * Textos e regras vêm de src/lib/exerciseFlags.ts (mesma fonte do editor do coach).
 */
import { cn } from "@/lib/utils";
import { EXERCISE_FLAG_SCOPE_LABEL, RIR_DEFINITION, flagInfoOf } from "@/lib/exerciseFlags";
import { FLAG_TONE } from "./exerciseFlagTone";

type Variant = "light" | "dark";
type Flaggable = { flag?: unknown; flagScope?: unknown } | null | undefined;

export function ExerciseFlagBadge({
  exercise,
  variant = "light",
  compact = false,
  className,
}: {
  exercise: Flaggable;
  variant?: Variant;
  /** Só o selo, sem a explicação (o lembrete da série já está na tela). */
  compact?: boolean;
  className?: string;
}) {
  const info = flagInfoOf(exercise);
  if (!info) return null;
  const tone = FLAG_TONE[info.tone];
  const dark = variant === "dark";
  return (
    <div className={cn("space-y-1.5", className)} data-testid="exercise-flag" data-flag={info.flag} data-scope={info.scope}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold leading-none", tone.chip)}>
          <span className={cn("h-2 w-2 shrink-0 rounded-full", tone.dot)} aria-hidden="true" />
          {info.label}
        </span>
        <span className={cn("text-[11px] font-medium", dark ? "text-white/60" : "text-muted-foreground")}>
          {EXERCISE_FLAG_SCOPE_LABEL[info.scope].student}
        </span>
      </div>
      {!compact && (
        <p className={cn("text-xs leading-snug", dark ? "text-white/70" : "text-muted-foreground")}>
          {info.detail} <span className="opacity-80">{RIR_DEFINITION}</span>
        </p>
      )}
    </div>
  );
}

/** Lembrete grande, para a série em que a sinalização vale (Modo Treino, tema escuro). */
export function ExerciseFlagReminder({ exercise, className }: { exercise: Flaggable; className?: string }) {
  const info = flagInfoOf(exercise);
  if (!info) return null;
  const tone = FLAG_TONE[info.tone];
  return (
    <div
      role="status"
      data-testid="exercise-flag-reminder"
      data-flag={info.flag}
      className={cn("rounded-2xl border-2 px-4 py-3", tone.box, className)}
    >
      <p className={cn("flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide", tone.title)}>
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", tone.dot)} aria-hidden="true" />
        {info.scope === "last" ? `${EXERCISE_FLAG_SCOPE_LABEL.last.lead}: ` : ""}
        {info.label}
      </p>
      <p className="mt-1 text-sm font-semibold leading-snug text-white">{info.reminder}</p>
    </div>
  );
}
