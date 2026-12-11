/**
 * Sinalização de esforço do exercício (ex.: "Última série até a falha"), como a aluna vê.
 *
 * - `ExerciseFlagBadge`: selo curto + uma frase simples. Nas telas claras (plano, periodização,
 *   prévia do coach) e no Modo Treino (variant="dark"). Sem sinalização, não renderiza nada.
 * - `ExerciseFlagReminder`: lembrete maior, só no Modo Treino, na série em que a sinalização vale.
 *
 * Textos e regras vêm de src/lib/exerciseFlags.ts (mesma fonte do editor do coach).
 */
import { Flame, Hand } from "lucide-react";
import { cn } from "@/lib/utils";
import { flagInfoOf, type ExerciseFlag } from "@/lib/exerciseFlags";

type Variant = "light" | "dark";

const ICON: Record<"push" | "hold", typeof Flame> = { push: Flame, hold: Hand };

export function ExerciseFlagBadge({
  exercise,
  variant = "light",
  compact = false,
  className,
}: {
  exercise: { flag?: unknown } | null | undefined;
  variant?: Variant;
  /** Só o selo, sem a frase de explicação (o lembrete da série já está na tela). */
  compact?: boolean;
  className?: string;
}) {
  const info = flagInfoOf(exercise);
  if (!info) return null;
  const Icon = ICON[info.tone];
  const dark = variant === "dark";
  const push = info.tone === "push";
  return (
    <div className={cn("space-y-1", className)} data-testid="exercise-flag" data-flag={info.flag}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold leading-none",
          push
            ? "border-primary/40 bg-primary/10 text-primary"
            : dark
              ? "border-white/25 bg-white/10 text-white"
              : "border-border bg-muted/60 text-foreground",
        )}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {info.label}
      </span>
      {!compact && (
        <p className={cn("text-xs leading-snug", dark ? "text-white/70" : "text-muted-foreground")}>{info.help}</p>
      )}
    </div>
  );
}

/** Lembrete grande, para a série em que a sinalização vale (Modo Treino, tema escuro). */
export function ExerciseFlagReminder({ flag, className }: { flag: ExerciseFlag; className?: string }) {
  const info = flagInfoOf({ flag });
  if (!info) return null;
  const Icon = ICON[info.tone];
  const push = info.tone === "push";
  return (
    <div
      role="status"
      data-testid="exercise-flag-reminder"
      className={cn(
        "flex items-start gap-3 rounded-2xl border-2 px-4 py-3",
        push ? "border-primary bg-primary/10" : "border-white/25 bg-white/5",
        className,
      )}
    >
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", push ? "text-primary" : "text-white")} aria-hidden="true" />
      <p className="text-sm font-bold leading-snug text-white">{info.reminder}</p>
    </div>
  );
}
