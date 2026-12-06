import { useEffect, useRef, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { searchExerciseLibrary, upsertExerciseClassification } from "@/lib/exerciseLibrary";
import { cn } from "@/lib/utils";
import {
  getLastPrescription,
  QUICK_SET_PRESETS,
  type RememberedPrescription,
} from "@/lib/prescriptionMemory";
import {
  classifyExerciseByName,
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUP_OPTIONS,
  type MuscleGroup,
} from "@/lib/muscleGroupClassifier";
import { toExerciseKey } from "@/lib/workoutTypes";
import { X, Maximize2, ImageOff } from "lucide-react";
import { useExerciseGif } from "@/hooks/useExerciseGif";
import { ExerciseGifDialog } from "@/components/shared/ExerciseGifDialog";

interface Suggestion {
  key: string;
  displayName: string;
  url: string;
}

interface Props {
  value: string;
  gifKey?: string;
  onChange: (patch: { name: string; gifKey?: string }) => void;
  placeholder?: string;
  className?: string;
  /** Coach atual — habilita memória de prescrição por exercício. */
  coachId?: string | null;
  /** Se fornecido, ao selecionar exercício restaura Sets/Reps/Cadência/Descanso. */
  onPrescriptionRestore?: (rx: RememberedPrescription) => void;
  /** Habilita chips de preset (4x8-12 etc). O callback recebe {sets, reps}. */
  onQuickPreset?: (preset: { sets: string; reps: string }) => void;
  /** Control placed between the thumbnail and exercise name. */
  beforeName?: ReactNode;
  /**
   * Chamado quando o exercício da linha fica definido: ao escolher da lista ou
   * ao sair do campo com um nome digitado. `prev` é o exercício de antes da edição.
   */
  onCommit?: (next: PickedExercise, prev: PickedExercise | null) => void;
}

export type PickedExercise = { name: string; gifKey?: string };

/**
 * Combobox de exercício para o coach: enquanto ele digita, sugere itens da
 * biblioteca (com miniatura do gif). Ao selecionar, grava name + gifKey.
 * Se o coach editar o texto depois de já ter selecionado, o gifKey é limpo
 * para não deixar um gif errado grudado num nome diferente.
 * Se digitar livremente e não bater com nada, salva sem gifKey (fallback por nome).
 */
export function ExercisePickerInput({
  value, gifKey, onChange, placeholder, className,
  coachId, onPrescriptionRestore, onQuickPreset, beforeName, onCommit,
}: Props) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const skipNextSearch = useRef(false);
  const skipNextBlur = useRef(false);
  // Prompt inline de grupo muscular — só aparece quando o coach digita um
  // nome novo que o classificador não reconheceu. Nunca bloqueia salvar.
  const [needsGroupPrompt, setNeedsGroupPrompt] = useState<string | null>(null);
  const lastHandledName = useRef<string>("");
  // Exercício da linha antes da edição atual (para o onCommit saber o que mudou).
  const committed = useRef<PickedExercise | null>(null);
  const [showGif, setShowGif] = useState(false);
  const gifUrl = useExerciseGif(value, gifKey);


  useEffect(() => {
    if (skipNextSearch.current) {
      skipNextSearch.current = false;
      return;
    }
    let alive = true;
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      searchExerciseLibrary(q, 12).then((res) => {
        if (!alive) return;
        setSuggestions(res);
        setHighlight(0);
      });
    }, 120);
    return () => { alive = false; clearTimeout(t); };
  }, [value]);

  const showList = open && suggestions.length > 0;

  const handlePick = (s: Suggestion) => {
    skipNextSearch.current = true;
    skipNextBlur.current = true;
    onChange({ name: s.displayName, gifKey: s.key });
    const prev = committed.current;
    committed.current = { name: s.displayName, gifKey: s.key };
    onCommit?.({ name: s.displayName, gifKey: s.key }, prev);
    setSuggestions([]);
    setOpen(false);
    setNeedsGroupPrompt(null);
    inputRef.current?.blur();
    if (coachId && onPrescriptionRestore) {
      const rx = getLastPrescription(coachId, s.displayName);
      if (rx && (rx.sets || rx.reps || rx.cadence || rx.rest)) {
        onPrescriptionRestore(rx);
      }
    }
  };

  // Ao sair do campo, se o coach digitou um nome livre que não bate com
  // nenhum item da biblioteca, tenta classificar silenciosamente. Se o
  // classificador reconhecer, grava direto. Se não, oferece um seletor
  // opcional (com botão "Pular") logo abaixo do input.
  const handleBlur = async () => {
    if (skipNextBlur.current) {
      skipNextBlur.current = false;
      return;
    }
    const name = value.trim();
    // Nome digitado livremente (sem item da biblioteca): conta como exercício definido.
    if (onCommit && name && !gifKey) {
      const prev = committed.current;
      if (!prev || prev.gifKey || toExerciseKey(prev.name.trim()) !== toExerciseKey(name)) {
        committed.current = { name };
        onCommit({ name }, prev);
      }
    }
    if (!name || name.length < 3) return;
    if (gifKey) return; // já tem match na biblioteca via seleção
    if (name === lastHandledName.current) return;
    lastHandledName.current = name;
    const key = toExerciseKey(name);
    const classification = classifyExerciseByName(name);
    if (classification.confidence === "auto" && classification.primary) {
      const result = await upsertExerciseClassification({
        exerciseKey: key,
        displayName: name,
        primaryMuscleGroup: classification.primary,
        secondaryMuscleGroups: classification.secondary,
        source: "auto",
      });
      if (!result.ok) {
        console.warn("[classificacao-grupo-muscular] falha ao salvar:", result.error);
      }
      setNeedsGroupPrompt(null);
    } else {
      // Registra como unclassified (silencioso) e mostra o prompt inline.
      const result = await upsertExerciseClassification({
        exerciseKey: key,
        displayName: name,
        primaryMuscleGroup: null,
        secondaryMuscleGroups: [],
        source: "unclassified",
      });
      if (!result.ok) {
        console.warn("[classificacao-grupo-muscular] falha ao salvar:", result.error);
      }
      setNeedsGroupPrompt(key);
    }
  };

  const resolveGroupPrompt = async (group: MuscleGroup | null) => {
    if (!needsGroupPrompt) return;
    if (group) {
      const result = await upsertExerciseClassification({
        exerciseKey: needsGroupPrompt,
        displayName: value.trim(),
        primaryMuscleGroup: group,
        secondaryMuscleGroups: [],
        source: "manual",
      });
      if (!result.ok) {
        console.warn("[classificacao-grupo-muscular] falha ao salvar:", result.error);
      }
    }
    setNeedsGroupPrompt(null);
  };

  return (
    <div className="flex flex-col">
    <div className="flex items-start gap-2">
      {gifUrl && (
        <div className="relative shrink-0 group/gif">
          <button
            type="button"
            onClick={() => setShowGif(true)}
            className="relative block w-10 h-10 rounded-md overflow-hidden border border-border/60 bg-white"
            title="Ver gif em tamanho maior"
            aria-label={`Ver GIF de ${value}`}
          >
            <img src={gifUrl} alt="" loading="lazy" className="w-full h-full object-contain" />
            <span className="absolute inset-0 hidden group-hover/gif:flex items-center justify-center bg-black/40">
              <Maximize2 className="w-3.5 h-3.5 text-white" />
            </span>
          </button>
          {/* No computador, passar o mouse mostra o GIF grande sem abrir nada. */}
          <div className="pointer-events-none absolute left-full top-0 z-50 ml-2 hidden w-56 overflow-hidden rounded-lg border border-border bg-white shadow-xl md:group-hover/gif:block" aria-hidden="true">
            <img src={gifUrl} alt="" className="aspect-square w-full object-contain" />
          </div>
        </div>
      )}
      {!gifUrl && value.trim().length >= 3 && (
        <button
          type="button"
          onClick={() => { inputRef.current?.focus(); setOpen(true); }}
          className="w-9 h-9 rounded shrink-0 border border-dashed border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center"
          title="Sem GIF: o aluno não vê a execução. Escolha o exercício na lista da biblioteca para vincular o GIF."
          aria-label="Exercício sem GIF: escolher na biblioteca"
          data-testid="exercise-no-gif"
        >
          <ImageOff className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
      {beforeName}
      <div className="flex-1 min-w-0">
    <Popover open={showList} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div className="relative">
          <Input
            ref={inputRef}
            value={value}
            onChange={(e) => {
              // se editou depois de já ter gifKey, invalida (nome mudou → gif pode não bater mais)
              onChange({ name: e.target.value, gifKey: gifKey ? undefined : gifKey });
              setOpen(true);
            }}
            onFocus={() => {
              setOpen(true);
              committed.current = { name: value.trim(), gifKey };
            }}
            onKeyDown={(e) => {
              if (!showList) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, suggestions.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); handlePick(suggestions[highlight]); }
              else if (e.key === "Escape") { setOpen(false); }
            }}
            onBlur={handleBlur}
            placeholder={placeholder}
            className={cn("h-8 text-xs", gifKey && "border-primary/40", className)}
            title={gifKey ? `GIF vinculado: ${gifKey}` : "Digite para buscar na biblioteca de exercícios"}
          />
        </div>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={2}
        className="p-1 w-[min(560px,calc(100vw-1.5rem))] max-h-[min(420px,70vh)] overflow-hidden"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        {/* Lista com GIF maior + prévia grande do exercício marcado (setas ou passar o mouse). */}
        <div className="flex gap-2 max-h-[min(410px,68vh)]">
          <div className="flex-1 min-w-0 overflow-y-auto" role="listbox" aria-label="Exercícios da biblioteca">
            {suggestions.map((s, i) => (
              <button
                key={s.key}
                type="button"
                role="option"
                aria-selected={i === highlight}
                onMouseDown={(e) => { e.preventDefault(); handlePick(s); }}
                onMouseEnter={() => setHighlight(i)}
                className={cn(
                  "flex items-center gap-2.5 w-full text-left rounded-md px-1.5 py-1.5 text-sm",
                  i === highlight ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
                )}
                data-testid="exercise-suggestion"
              >
                <img
                  src={s.url}
                  alt=""
                  loading="lazy"
                  className="w-16 h-16 rounded-md object-contain bg-white flex-shrink-0"
                />
                <span className="line-clamp-2 leading-snug">{s.displayName}</span>
              </button>
            ))}
          </div>
          {suggestions[highlight] && (
            <div className="hidden sm:flex w-[210px] shrink-0 flex-col gap-1.5 p-1" aria-hidden="true" data-testid="exercise-suggestion-preview">
              <div className="aspect-square w-full overflow-hidden rounded-lg bg-white">
                <img src={suggestions[highlight].url} alt="" className="h-full w-full object-contain" />
              </div>
              <p className="text-xs font-semibold leading-snug">{suggestions[highlight].displayName}</p>
              <p className="text-[10px] text-muted-foreground">Enter ou clique para escolher · ↑↓ para trocar</p>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
      </div>
    </div>
    {onQuickPreset && (
      <div className="flex flex-wrap gap-1 mt-1">
        {QUICK_SET_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => onQuickPreset({ sets: p.sets, reps: p.reps })}
            className="text-[10px] px-2 py-0.5 rounded-full border border-border/60 text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>
    )}
    {needsGroupPrompt && (
      <div className="mt-1 flex items-center gap-1 rounded-md border border-dashed border-border/60 bg-muted/30 px-2 py-1">
        <span className="text-[10px] text-muted-foreground shrink-0">Grupo muscular?</span>
        <select
          className="h-7 md:h-6 text-base md:text-[10px] rounded border border-border/60 bg-background px-1 flex-1 min-w-0"
          defaultValue=""
          onChange={(e) => {
            const v = e.target.value as MuscleGroup | "";
            if (v) resolveGroupPrompt(v);
          }}
        >
          <option value="" disabled>Selecionar…</option>
          {MUSCLE_GROUP_OPTIONS.map((g) => (
            <option key={g} value={g}>{MUSCLE_GROUP_LABELS[g]}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => resolveGroupPrompt(null)}
          title="Pular — revisar depois"
          className="text-[10px] text-muted-foreground hover:text-foreground px-1"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    )}
    <ExerciseGifDialog open={showGif} onOpenChange={setShowGif} gifUrl={gifUrl} exerciseName={value} />
    </div>
  );
}
