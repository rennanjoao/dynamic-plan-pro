import { useState } from "react";
import {
  MEAL_DIFFICULTY_REASONS, reasonsMarked, toggleDifficulty, type MealDifficultyReason,
} from "@/lib/mealDifficulty";
import { localDateKey } from "@/lib/dateOnly";
import { cn } from "@/lib/utils";

/** "Teve dificuldade nessa refeição?" no rodapé de cada refeição. */
export default function MealDifficulty({ userId, meal }: { userId: string; meal: string }) {
  const day = localDateKey();
  const [marked, setMarked] = useState<string[]>(() => reasonsMarked(userId, meal, day));
  const [open, setOpen] = useState(false);
  const show = open || marked.length > 0;

  const toggle = (reason: MealDifficultyReason) => setMarked(toggleDifficulty(userId, meal, reason, day));

  return (
    <div className="pt-1" data-testid="meal-difficulty">
      <button
        type="button"
        aria-expanded={show}
        onClick={() => setOpen((v) => !v)}
        className="text-xs font-semibold text-muted-foreground underline underline-offset-2 py-2"
      >
        Teve dificuldade nessa refeição?
      </button>
      {show && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {MEAL_DIFFICULTY_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                aria-pressed={marked.includes(reason)}
                onClick={() => toggle(reason)}
                className={cn(
                  "min-h-10 px-3 rounded-full border text-xs font-semibold active:scale-95 transition-all",
                  marked.includes(reason) ? "border-primary bg-primary/15 text-primary" : "border-border bg-background/60 text-foreground",
                )}
              >
                {reason}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {marked.length ? "Anotado. Vai junto no seu próximo check-in." : "Um toque: vai junto no seu próximo check-in."}
          </p>
        </div>
      )}
    </div>
  );
}
