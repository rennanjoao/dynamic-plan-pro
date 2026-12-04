/**
 * Observação padrão por exercício (coach_exercise_notes, privado do coach).
 * Chave: gifKey do exercício (quando veio da biblioteca) ou o nome normalizado.
 * Ao puxar o exercício para qualquer aluno, a observação salva já vem preenchida.
 *
 * Guardado num cache simples por coach (sem React Query), para o construtor
 * funcionar em qualquer tela — inclusive fora de um QueryClientProvider.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { sb } from "@/integrations/supabase/untyped";
import { toExerciseKey } from "@/lib/workoutTypes";

export type ExerciseNotesMap = Map<string, string>;
type ExLike = { name?: string | null; gifKey?: string | null };

/** Chaves possíveis do exercício: gifKey primeiro, depois o nome. */
export function exerciseNoteKeys(ex: ExLike): string[] {
  const keys: string[] = [];
  if (ex.gifKey) keys.push(ex.gifKey);
  const byName = toExerciseKey(String(ex.name ?? "").trim());
  if (byName && !keys.includes(byName)) keys.push(byName);
  return keys;
}

export function findSavedNote(map: ExerciseNotesMap | undefined, ex: ExLike): string | null {
  if (!map) return null;
  for (const k of exerciseNoteKeys(ex)) { const n = map.get(k); if (n) return n; }
  return null;
}

// ── Cache por coach ──────────────────────────────────────────────────────────
const EMPTY: ExerciseNotesMap = new Map();
const maps = new Map<string, ExerciseNotesMap>();
const loading = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

async function load(coachId: string) {
  if (maps.has(coachId) || loading.has(coachId)) return;
  loading.add(coachId);
  try {
    const { data, error } = await sb.from("coach_exercise_notes").select("exercise_key, notes").eq("coach_id", coachId);
    // Sem a tabela (migração não aplicada) segue sem observação padrão.
    maps.set(coachId, error ? new Map() : new Map((data ?? []).map((r: { exercise_key: string; notes: string }) => [r.exercise_key, r.notes])));
  } catch {
    maps.set(coachId, new Map());
  } finally {
    loading.delete(coachId);
    emit();
  }
}

/** Só para testes. */
export function __setExerciseNotes(coachId: string, entries: Record<string, string>) {
  maps.set(coachId, new Map(Object.entries(entries)));
  emit();
}

export function useExerciseNotes(coachId: string | null): { data: ExerciseNotesMap | undefined } {
  useEffect(() => { if (coachId) void load(coachId); }, [coachId]);
  const data = useSyncExternalStore(subscribe, () => (coachId ? maps.get(coachId) ?? EMPTY : EMPTY));
  return { data };
}

type MutateOpts = { onSuccess?: () => void; onError?: (e: unknown) => void };

export function useSaveExerciseNote(coachId: string | null) {
  const [isPending, setPending] = useState(false);
  const mutate = useCallback(async ({ ex, notes }: { ex: ExLike; notes: string | null }, opts: MutateOpts = {}) => {
    try {
      if (!coachId) throw new Error("Sem coach");
      const keys = exerciseNoteKeys(ex);
      if (!keys.length) throw new Error("Escolha o exercício antes de salvar a observação.");
      const text = (notes ?? "").trim().slice(0, 500);
      setPending(true);
      const { error } = text
        ? await sb.from("coach_exercise_notes").upsert({ coach_id: coachId, exercise_key: keys[0], notes: text }, { onConflict: "coach_id,exercise_key" })
        // Remover: apaga por gifKey e por nome (pode ter sido salva de qualquer um dos dois jeitos).
        : await sb.from("coach_exercise_notes").delete().eq("coach_id", coachId).in("exercise_key", keys);
      if (error) throw error;
      const next = new Map(maps.get(coachId) ?? []);
      if (text) next.set(keys[0], text); else keys.forEach((k) => next.delete(k));
      maps.set(coachId, next);
      emit();
      opts.onSuccess?.();
    } catch (e) {
      opts.onError?.(e);
    } finally {
      setPending(false);
    }
  }, [coachId]);
  return { mutate, isPending };
}
