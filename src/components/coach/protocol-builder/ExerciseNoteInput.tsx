/**
 * Campo "Obs" do exercício com o atalho de observação padrão.
 * O marcador dentro do campo salva a observação para este exercício: ao puxar
 * o mesmo exercício para qualquer aluno, ela já vem preenchida (só novos treinos).
 *
 * Estados do marcador:
 * - contorno: obs escrita, sem padrão → clique salva como padrão;
 * - preenchido: obs igual à padrão → clique remove o padrão;
 * - "+": campo vazio e existe padrão → clique usa a padrão;
 * - ponto: existe padrão diferente da obs → menu (usar a padrão / salvar esta / remover).
 */
import { Bookmark, BookmarkCheck, BookmarkPlus, BookmarkX, Maximize2, Minimize2, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { AutoGrowTextarea } from "@/components/shared/ExpandableTextarea";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { EXERCISE_NOTE_MAX, findSavedNote, useExerciseNotes, useSaveExerciseNote } from "@/hooks/useExerciseNotes";
import { ExerciseAudioControl } from "./ExerciseAudioControl";

const SCOPE = "vem pronta ao adicionar este exercício para qualquer aluno (só novos treinos)";
const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Frases de um toque: aparecem só com o campo em uso, para não ocupar a tela. */
const QUICK_NOTE_PHRASES = ["2 séries de reconhecimento", "1 série de aquecimento", "Descida controlada"];

export function ExerciseNoteInput({
  coachId, exercise, value, onChange, className, audioPath, onAudioChange,
}: {
  coachId: string | null;
  exercise: { name?: string | null; gifKey?: string | null };
  value: string;
  onChange: (v: string) => void;
  className?: string;
  /** Áudio do exercício (microfone dentro do campo). Sem onAudioChange, sem microfone. */
  audioPath?: string | null;
  onAudioChange?: (path: string | null) => void;
}) {
  const { data: notes } = useExerciseNotes(coachId);
  const save = useSaveExerciseNote(coachId);
  const saved = findSavedNote(notes, exercise);
  const text = (value ?? "").trim();
  const name = String(exercise.name ?? "").trim();
  const isDefault = !!saved && saved === text;
  const differs = !!saved && !!text && saved !== text;
  const showButton = !!coachId && !!name && (!!text || !!saved);
  const showAudio = !!coachId && !!name && !!onAudioChange;

  const persist = (next: string | null, previous: string | null, done: string) => {
    if (next && next.length > EXERCISE_NOTE_MAX) {
      toast.error(`A observação padrão aceita até ${EXERCISE_NOTE_MAX} caracteres (esta tem ${next.length}).`);
      return;
    }
    save.mutate({ ex: exercise, notes: next }, {
      onSuccess: () => toast.success(done, {
        action: { label: "Desfazer", onClick: () => save.mutate({ ex: exercise, notes: previous }) },
      }),
      onError: (e) => toast.error(e instanceof Error && e.message ? e.message : "Não foi possível salvar a observação padrão."),
    });
  };
  const saveAsDefault = () => persist(text, saved, saved
    ? `Observação padrão de "${name}" atualizada.`
    : `Observação padrão de "${name}" salva: ${SCOPE}.`);
  const removeDefault = () => persist(null, saved, `Observação padrão de "${name}" removida.`);
  const useDefault = () => { if (saved) onChange(saved); };

  const [expanded, setExpanded] = useState(false);
  const [inUse, setInUse] = useState(false);
  const phrases = inUse ? QUICK_NOTE_PHRASES.filter((p) => !text.toLowerCase().includes(p.toLowerCase())) : [];
  const addPhrase = (p: string) => onChange(text ? `${text.replace(/[.;,]+$/, "")}. ${p}` : p);
  // O botão de ampliar só aparece quando a obs não cabe numa linha (ou já está ampliada).
  const showExpand = expanded || text.length > 28;
  const icons = (showButton ? 1 : 0) + (showAudio ? 1 : 0) + (showExpand ? 1 : 0);
  const pad = icons === 3 ? "pr-[5.75rem]" : icons === 2 ? "pr-16" : icons === 1 ? "pr-9" : "";

  const btn = "absolute right-0.5 top-0.5 inline-flex h-7 w-7 items-center justify-center rounded transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div
      className={cn("relative min-w-0", className)}
      onFocus={(e) => { if ((e.target as HTMLElement).matches("input, textarea")) setInUse(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setInUse(false); }}
    >
      {/* Uma linha só; cresce apenas quando o coach clica em "ampliar" (e volta ao clicar de novo). */}
      {expanded ? (
        <AutoGrowTextarea
          rows={1}
          maxHeight={220}
          autoFocus
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); if (e.key === "Escape") setExpanded(false); }}
          placeholder={saved && !text ? "Obs (há uma padrão)" : "Obs"}
          aria-label="Observação"
          className={cn("min-h-8 py-1.5 leading-snug text-base md:text-sm min-w-0", pad)}
        />
      ) : (
        <Input
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={saved && !text ? "Obs (há uma padrão)" : "Obs"}
          aria-label="Observação"
          title={text.length > 30 ? text : undefined}
          className={cn("h-8 text-base md:text-sm min-w-0", pad)}
        />
      )}
      {showExpand && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className={cn(btn, expanded ? "text-primary" : "text-muted-foreground hover:text-primary")}
          style={{ right: `${0.125 + 1.875 * ((showButton ? 1 : 0) + (showAudio ? 1 : 0))}rem` }}
          title={expanded ? "Recolher a obs" : "Ampliar a obs"}
          aria-label={expanded ? "Recolher a observação" : "Ampliar a observação"}
          aria-pressed={expanded}
          data-testid="exercise-note-expand"
        >
          {expanded ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>
      )}
      {phrases.length > 0 && (
        // Flutua sobre a linha de baixo: nada na tela muda de lugar ao clicar no campo.
        <div className="absolute left-0 top-full z-40 mt-1 flex w-max max-w-[min(100%,22rem)] flex-wrap gap-1 rounded-md border border-border bg-popover p-1 shadow-md" data-testid="note-phrases">
          {phrases.map((p) => (
            <button
              key={p}
              type="button"
              // mouseDown evita que o campo perca o foco antes do clique.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => addPhrase(p)}
              className="rounded-full border border-border/60 px-2 py-0.5 text-[11px] text-muted-foreground hover:border-primary/50 hover:text-primary"
            >
              {p}
            </button>
          ))}
        </div>
      )}
      {showAudio && (
        <ExerciseAudioControl
          coachId={coachId}
          exercise={exercise}
          audioPath={audioPath}
          onChange={onAudioChange!}
          className={cn("absolute top-0.5", showButton ? "right-8" : "right-0.5")}
        />
      )}
      {showButton && (differs ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={save.isPending}
            className={cn(btn, "text-muted-foreground hover:text-primary")}
            title={`Esta obs é diferente da padrão ("${short(saved!)}")`}
            aria-label="Opções da observação padrão"
            data-testid="exercise-note-default"
            data-state-note="differs"
          >
            <span className="relative inline-flex">
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-72">
            <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
              Padrão: <span className="text-foreground">"{short(saved!, 90)}"</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={useDefault}>
              <RotateCcw className="w-3.5 h-3.5 mr-2" aria-hidden="true" /> Usar a observação padrão
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={saveAsDefault}>
              <BookmarkCheck className="w-3.5 h-3.5 mr-2" aria-hidden="true" /> Salvar esta como padrão
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={removeDefault} className="text-destructive focus:text-destructive">
              <BookmarkX className="w-3.5 h-3.5 mr-2" aria-hidden="true" /> Remover observação padrão
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button
          type="button"
          onClick={isDefault ? removeDefault : saved ? useDefault : saveAsDefault}
          disabled={save.isPending}
          className={cn(btn, isDefault ? "text-primary" : "text-muted-foreground hover:text-primary")}
          title={isDefault
            ? `Observação padrão: ${SCOPE}. Clique para remover o padrão.`
            : saved
              ? `Usar a observação padrão: "${short(saved)}"`
              : `Salvar como observação padrão: ${SCOPE}`}
          aria-label={isDefault ? "Remover observação padrão" : saved ? "Usar a observação padrão" : "Salvar como observação padrão"}
          aria-pressed={isDefault}
          data-testid="exercise-note-default"
          data-state-note={isDefault ? "default" : saved ? "empty-with-default" : "none"}
        >
          {isDefault
            ? <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
            : saved
              ? <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              : <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
}

export default ExerciseNoteInput;
