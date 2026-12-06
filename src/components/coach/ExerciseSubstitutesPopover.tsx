// Curadoria de alternativas: sugestões de teste nunca são aplicadas sozinhas.
import { useEffect, useMemo, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Repeat2, X, RefreshCw, Plus, Maximize2 } from "lucide-react";
import { ExerciseGifDialog } from "@/components/shared/ExerciseGifDialog";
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
  /** Muda as alternativas; `notes` vem junto já sem as obs das alternativas tiradas. */
  onChange: (next: string[], notes?: Record<string, string>) => void;
  /** Obs do coach para cada alternativa (o aluno vê ao trocar). */
  notes?: Record<string, string>;
  onNotesChange?: (next: Record<string, string>) => void;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}

export function ExerciseSubstitutesPopover({ coachId, exerciseName, gifKey, value, onChange, notes, onNotesChange, open: openProp, onOpenChange }: Props) {
  // GIF/nome das alternativas escolhidas (resolvidos pela biblioteca) e GIF em tela grande.
  const [entries, setEntries] = useState<Record<string, { displayName: string; url: string }>>({});
  const [zoom, setZoom] = useState<{ displayName: string; url: string } | null>(null);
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

  useEffect(() => {
    if (!open) return;
    const missing = (value ?? []).filter((k) => !entries[k]);
    if (!missing.length) return;
    let alive = true;
    Promise.all(missing.map((k) => getLibraryEntry(undefined, k).catch(() => null))).then((list) => {
      if (!alive) return;
      setEntries((prev) => {
        const next = { ...prev };
        list.forEach((e, i) => { if (e) next[missing[i]] = { displayName: e.displayName, url: e.url }; });
        return next;
      });
    });
    return () => { alive = false; };
  }, [open, value, entries]);

  const removeAlternative = (k: string) => {
    const next = selected.filter((key) => key !== k);
    if (!notes || !(k in notes)) { onChange(next); return; }
    const nextNotes = { ...notes };
    delete nextNotes[k];
    onChange(next, nextNotes);
  };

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
      <PopoverContent align="start" className="w-[360px] max-w-[calc(100vw-2rem)] max-h-[80vh] overflow-y-auto p-3 space-y-3">
        <p className="text-xs font-semibold text-foreground">Alternativas para a aluna</p>
        <div className="border-b border-border pb-3 space-y-2">
          <p className="text-[11px] font-semibold text-primary">{suggested === manualSuggestion ? "Escolhida por você" : suggested?.learned ? "Aprendida das suas escolhas" : "Sugestão da biblioteca · teste"}</p>
          {loading ? <p className="text-xs text-muted-foreground" role="status">Buscando alternativa…</p> : suggested ? (
            <>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setZoom({ displayName: suggested.displayName, url: suggested.url })} className="group relative w-16 h-16 shrink-0 overflow-hidden rounded bg-white" aria-label={`Ver GIF de ${suggested.displayName}`} title="Ver GIF grande">
                  <img src={suggested.url} alt="" className="h-full w-full object-contain" />
                  <span className="absolute inset-0 hidden items-center justify-center bg-black/40 group-hover:flex"><Maximize2 className="w-3.5 h-3.5 text-white" /></span>
                </button>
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
          <ul className="space-y-2" data-testid="substitutes-selected">
            {selected.map((k) => {
              const alt = alternatives.find((e) => e.key === k);
              const info = entries[k] ?? (alt ? { displayName: alt.displayName, url: alt.url } : null);
              const label = info?.displayName ?? k.replace(/_/g, " ");
              return (
                <li key={k} className="rounded-lg border border-primary/40 bg-primary/5 p-1.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    {info?.url ? (
                      <button type="button" onClick={() => setZoom({ displayName: label, url: info.url })} className="group relative h-12 w-12 shrink-0 overflow-hidden rounded bg-white" aria-label={`Ver GIF de ${label}`} title="Ver GIF grande">
                        <img src={info.url} alt="" className="h-full w-full object-contain" />
                        <span className="absolute inset-0 hidden items-center justify-center bg-black/40 group-hover:flex"><Maximize2 className="w-3.5 h-3.5 text-white" /></span>
                      </button>
                    ) : <span className="h-12 w-12 shrink-0 rounded bg-muted" aria-hidden="true" />}
                    <span className="flex-1 min-w-0 text-xs font-medium text-primary break-words">{label}</span>
                    <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={saving} onClick={() => removeAlternative(k)} aria-label={`Remover ${label}`}><X className="w-3.5 h-3.5" /></Button>
                  </div>
                  {onNotesChange && (
                    <Input
                      value={notes?.[k] ?? ""}
                      onChange={(e) => {
                        const next = { ...(notes ?? {}) };
                        const t = e.target.value;
                        if (t) next[k] = t.slice(0, 300); else delete next[k];
                        onNotesChange(next);
                      }}
                      placeholder="Obs desta alternativa (o aluno vê ao trocar)"
                      aria-label={`Observação de ${label}`}
                      className="h-8 text-base md:text-xs"
                      data-testid="substitute-note"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar exercício…" aria-label="Buscar alternativa" className="h-8 text-xs" disabled={saving} />
        <div className="max-h-[220px] overflow-y-auto space-y-0.5">
          {loading || searchLoading ? <p className="text-[11px] text-muted-foreground py-2" role="status">Carregando…</p> : visible.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-2 text-center">Nenhuma alternativa disponível.</p>
          ) : visible.map((s) => {
            const url = (s as { url?: string }).url;
            return (
              <div key={s.key} className="flex items-center gap-1.5">
                {url && (
                  <button type="button" onClick={() => setZoom({ displayName: s.displayName, url })} className="h-10 w-10 shrink-0 overflow-hidden rounded bg-white" aria-label={`Ver GIF de ${s.displayName}`} title="Ver GIF grande">
                    <img src={url} alt="" loading="lazy" className="h-full w-full object-contain" />
                  </button>
                )}
                <Button type="button" variant="ghost" disabled={saving} onClick={() => void pickAlternative(s.key)} className="flex-1 justify-start h-auto text-left text-[11px] px-2 py-1.5 whitespace-normal break-words">{replacing ? `Selecionar ${s.displayName}` : s.displayName}</Button>
              </div>
            );
          })}
        </div>
      </PopoverContent>
      <ExerciseGifDialog open={!!zoom} onOpenChange={(v) => { if (!v) setZoom(null); }} gifUrl={zoom?.url ?? null} exerciseName={zoom?.displayName ?? ""} />
    </Popover>
  );
}
