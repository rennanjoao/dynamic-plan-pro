// Curadoria de alternativas: sugestões de teste nunca são aplicadas sozinhas.
import { useEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Repeat2, X, RefreshCw, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchExerciseLibrary, getLibraryEntry } from "@/lib/exerciseLibrary";
import { getExerciseAlternatives, getSubstitutionSourceKey } from "@/lib/exerciseSubstitutionSuggestions";
import { confirmSubstitutionPreference, type AlternativeSuggestion } from "@/lib/exerciseSubstitutionMemory";
import { toast } from "sonner";
import { MUSCLE_GROUP_LABELS } from "@/lib/muscleGroupClassifier";
import { toExerciseKey } from "@/lib/workoutTypes";

interface Props {
  coachId?: string | null;
  exerciseName: string;
  gifKey?: string;
  value: string[];
  onChange: (next: string[]) => void;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}

export function ExerciseSubstitutesPopover({ coachId, exerciseName, gifKey, value, onChange, open: openProp, onOpenChange }: Props) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => {
    if (v) { setQuery(""); setSuggestionIndex(0); setManualSuggestion(null); setReplacing(false); }
    if (onOpenChange) onOpenChange(v); else setOpenState(v);
  };
  const [query, setQuery] = useState("");
  const [alternatives, setAlternatives] = useState<AlternativeSuggestion[]>([]);
  const [manualSuggestion, setManualSuggestion] = useState<AlternativeSuggestion | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [suggestions, setSuggestions] = useState<Array<{ key: string; displayName: string }>>([]);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const selected = value ?? [];

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setFailed(false);
    setAlternatives([]);
    setSuggestionIndex(0);
    setManualSuggestion(null);
    setReplacing(false);
    getExerciseAlternatives(exerciseName, gifKey, coachId)
      .then((list) => { if (alive) setAlternatives(list); })
      .catch(async () => {
        if (!alive) return;
        if (coachId) toast.warning("Não foi possível consultar suas escolhas anteriores.");
        try {
          const list = await getExerciseAlternatives(exerciseName, gifKey);
          if (alive) setAlternatives(list);
        } catch { if (alive) setFailed(true); }
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [open, exerciseName, gifKey, coachId]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setSuggestions([]);
    setSearchLoading(query.trim().length >= 2);
    if (query.trim().length >= 2) {
      searchExerciseLibrary(query, 20)
        .then((list) => { if (alive) setSuggestions(list); })
        .catch(() => { if (alive) setFailed(true); })
        .finally(() => { if (alive) setSearchLoading(false); });
    }
    return () => { alive = false; };
  }, [open, query]);

  const available = useMemo(() => alternatives.filter((s) => !selected.includes(s.key)), [alternatives, selected]);
  const suggested = manualSuggestion && !selected.includes(manualSuggestion.key) ? manualSuggestion : available[suggestionIndex % Math.max(available.length, 1)];
  const visible = (query.trim().length >= 2 ? suggestions : alternatives).filter((s) =>
    !selected.includes(s.key) && s.key !== gifKey && s.key !== toExerciseKey(exerciseName)
      && toExerciseKey(s.displayName) !== toExerciseKey(exerciseName),
  );
  const addAlternative = async (key: string) => {
    if (savingRef.current || selected.includes(key)) return;
    savingRef.current = true;
    setSaving(true);
    onChange([...selected, key]);
    try {
      if (coachId) {
        const sourceKey = await getSubstitutionSourceKey(exerciseName, gifKey);
        await confirmSubstitutionPreference(sourceKey, key);
        toast.success("Alternativa adicionada. Escolha registrada.");
      }
    } catch {
      toast.warning("Alternativa adicionada, mas não foi possível registrar o aprendizado.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const pickAlternative = async (key: string) => {
    if (!replacing) { await addAlternative(key); return; }
    try {
      const entry = await getLibraryEntry(undefined, key);
      if (!entry) { toast.error("Este exercício não está disponível."); return; }
      setManualSuggestion(entry);
      setQuery("");
      setReplacing(false);
    } catch { toast.error("Não foi possível selecionar o exercício."); }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button" variant="ghost" size="icon"
          title="Alternativas para a aluna"
          aria-label={`Alternativas para ${exerciseName || "o exercício"}`}
          disabled={!exerciseName.trim()}
          className={cn("h-8 w-8 shrink-0 relative", selected.length ? "text-primary" : "text-muted-foreground hover:text-primary")}
          data-testid="substitutes-chip"
        >
          <Repeat2 className="w-4 h-4" />
          {selected.length > 0 && <span className="absolute right-0 top-0 text-[9px] font-bold">{selected.length}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[320px] max-w-[calc(100vw-2rem)] p-3 space-y-3">
        <p className="text-xs font-semibold text-foreground">Alternativas para a aluna</p>
        <div className="border-b border-border pb-3 space-y-2">
          <p className="text-[11px] font-semibold text-primary">{suggested === manualSuggestion ? "Escolhida por você" : suggested?.learned ? "Aprendida das suas escolhas" : "Sugestão da biblioteca · teste"}</p>
          {loading ? <p className="text-xs text-muted-foreground" role="status">Buscando alternativa…</p> : suggested ? (
            <>
              <div className="flex items-center gap-2">
                <img src={suggested.url} alt="" className="w-12 h-12 shrink-0 rounded object-cover bg-muted" />
                <div className="min-w-0">
                  <p className="text-xs font-medium break-words">{suggested.displayName}</p>
                  <p className="text-[10px] text-muted-foreground">Grupo: {suggested.primaryMuscleGroup ? MUSCLE_GROUP_LABELS[suggested.primaryMuscleGroup] : "—"}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <Button type="button" size="sm" variant="outline" className="h-8 text-[11px]" disabled={saving} onClick={() => void addAlternative(suggested.key)}><Plus className="w-3 h-3 mr-1" /> Adicionar alternativa</Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" title="Outra sugestão" aria-label="Outra sugestão" disabled={saving || available.length < 2} onClick={() => { setManualSuggestion(null); setSuggestionIndex((i) => i + 1); }}><RefreshCw className="w-3.5 h-3.5" /></Button>
                <Button type="button" size="sm" variant="ghost" className="h-8 text-[11px]" disabled={saving} onClick={() => { setReplacing(true); setQuery(""); searchRef.current?.focus(); }}><Repeat2 className="w-3 h-3 mr-1" /> Trocar sugestão</Button>
              </div>
            </>
          ) : <p className="text-[11px] text-muted-foreground">{failed ? "Não foi possível carregar as alternativas." : "Sem sugestão para este exercício. Busque uma alternativa abaixo."}</p>}
        </div>
        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {selected.map((k) => (
              <span key={k} className="flex items-center gap-1 text-[10px] rounded border border-primary/40 bg-primary/10 text-primary px-2 py-0.5 max-w-full">
                <span className="break-words min-w-0">{alternatives.find((e) => e.key === k)?.displayName ?? k.replace(/_/g, " ")}</span>
                <Button type="button" size="icon" variant="ghost" className="h-6 w-6 shrink-0" disabled={saving} onClick={() => onChange(selected.filter((key) => key !== k))} aria-label={`Remover ${k.replace(/_/g, " ")}`}><X className="w-3 h-3" /></Button>
              </span>
            ))}
          </div>
        )}
        <Input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar exercício…" aria-label="Buscar alternativa" className="h-8 text-xs" disabled={saving} />
        <div className="max-h-[180px] overflow-y-auto space-y-0.5">
          {loading || searchLoading ? <p className="text-[11px] text-muted-foreground py-2" role="status">Carregando…</p> : visible.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-2 text-center">Nenhuma alternativa disponível.</p>
          ) : visible.map((s) => (
            <Button key={s.key} type="button" variant="ghost" disabled={saving} onClick={() => void pickAlternative(s.key)} className="w-full justify-start h-auto text-left text-[11px] px-2 py-1.5 whitespace-normal break-words">{replacing ? `Selecionar ${s.displayName}` : s.displayName}</Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
