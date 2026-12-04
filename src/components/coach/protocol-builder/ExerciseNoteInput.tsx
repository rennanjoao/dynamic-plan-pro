/**
 * Campo "Obs" do exercício com o atalho de observação padrão.
 * O marcador dentro do campo salva a observação para este exercício: ao puxar
 * o mesmo exercício para qualquer aluno, ela já vem preenchida.
 */
import { Bookmark, BookmarkCheck } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { findSavedNote, useExerciseNotes, useSaveExerciseNote } from "@/hooks/useExerciseNotes";

export function ExerciseNoteInput({
  coachId, exercise, value, onChange, className,
}: {
  coachId: string | null;
  exercise: { name?: string | null; gifKey?: string | null };
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const { data: notes } = useExerciseNotes(coachId);
  const save = useSaveExerciseNote(coachId);
  const saved = findSavedNote(notes, exercise);
  const text = (value ?? "").trim();
  const isDefault = !!saved && saved === text;
  const hasName = !!String(exercise.name ?? "").trim();
  const canSave = !!coachId && hasName && (!!text || !!saved);

  const toggle = () => {
    if (!canSave) return;
    if (isDefault) {
      save.mutate({ ex: exercise, notes: null }, {
        onSuccess: () => toast.success("Observação padrão removida deste exercício."),
        onError: () => toast.error("Não foi possível remover a observação padrão."),
      });
      return;
    }
    if (!text) return;
    save.mutate({ ex: exercise, notes: text }, {
      onSuccess: () => toast.success(`Observação salva para "${String(exercise.name).trim()}". Vem pronta para qualquer aluno.`),
      onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível salvar a observação."),
    });
  };

  return (
    <div className={cn("relative min-w-0", className)}>
      <Input
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Obs"
        aria-label="Observação"
        className={cn("h-8 text-base md:text-sm min-w-0", (text || saved) && hasName && "pr-8")}
      />
      {hasName && (text || saved) && (
        <button
          type="button"
          onClick={toggle}
          disabled={!canSave || save.isPending}
          className={cn(
            "absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 transition-colors disabled:opacity-40",
            isDefault ? "text-primary" : "text-muted-foreground hover:text-primary",
          )}
          title={isDefault
            ? "Observação padrão deste exercício (vem pronta para qualquer aluno). Clique para remover o padrão."
            : saved
              ? `Substituir a observação padrão ("${saved}") por esta`
              : "Salvar como observação padrão deste exercício"}
          aria-label={isDefault ? "Remover observação padrão" : "Salvar como observação padrão"}
          aria-pressed={isDefault}
          data-testid="exercise-note-default"
        >
          {isDefault ? <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" /> : <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}

export default ExerciseNoteInput;
