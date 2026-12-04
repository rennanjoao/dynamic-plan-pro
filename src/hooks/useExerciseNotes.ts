/**
 * Observação padrão por exercício (coach_exercise_notes, privado do coach).
 * Chaves: gifKey do exercício (quando veio da biblioteca) e o nome normalizado.
 * Ao puxar o exercício para qualquer aluno, a observação salva já vem preenchida.
 *
 * Cache simples por coach (mesmo padrão de prescriptionMemory), para o construtor
 * funcionar em qualquer tela — inclusive fora de um QueryClientProvider.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { sb } from "@/integrations/supabase/untyped";
import { toExerciseKey } from "@/lib/workoutTypes";

export type ExerciseNotesMap = Map<string, string>;
export type ExerciseIdentity = { name?: string | null; gifKey?: string | null };

export const EXERCISE_NOTE_MAX = 500;

/** Chaves possíveis do exercício: gifKey primeiro, depois o nome. */
export function exerciseNoteKeys(ex: ExerciseIdentity): string[] {
  const keys: string[] = [];
  if (ex.gifKey) keys.push(ex.gifKey);
  const byName = toExerciseKey(String(ex.name ?? "").trim());
  if (byName && !keys.includes(byName)) keys.push(byName);
  return keys;
}

export function findSavedNote(map: ExerciseNotesMap | undefined, ex: ExerciseIdentity): string | null {
  if (!map) return null;
  for (const k of exerciseNoteKeys(ex)) { const n = map.get(k); if (n) return n; }
  return null;
}

/**
 * Obs da linha quando o exercício muda (escolhido da lista ou digitado).
 * A obs padrão acompanha o exercício: campo vazio recebe a padrão do novo
 * exercício; obs que era a padrão do exercício anterior é trocada (ou limpa).
 * Obs escrita à mão nunca é mexida. Retorna null quando não há o que mudar.
 */
export function noteOnExerciseChange(
  map: ExerciseNotesMap | undefined,
  currentNotes: string | null | undefined,
  prev: ExerciseIdentity | null,
  next: ExerciseIdentity,
): string | null {
  const cur = String(currentNotes ?? "").trim();
  const prevDefault = prev ? findSavedNote(map, prev) : null;
  if (cur && cur !== prevDefault) return null;
  const nextDefault = findSavedNote(map, next) ?? "";
  return nextDefault === cur ? null : nextDefault;
}

/** Preenche a obs vazia dos exercícios com a obs padrão (ex.: ao aplicar um modelo de treino). */
export function fillDefaultNotes<E extends ExerciseIdentity & { notes?: string | null }>(
  exercises: E[],
  map: ExerciseNotesMap | undefined,
): E[] {
  if (!map?.size) return exercises;
  return exercises.map((ex) => {
    if (String(ex.notes ?? "").trim()) return ex;
    const note = findSavedNote(map, ex);
    return note ? { ...ex, notes: note } : ex;
  });
}

// ── Cache por coach ──────────────────────────────────────────────────────────
const EMPTY: ExerciseNotesMap = new Map();
const maps = new Map<string, ExerciseNotesMap>();
const loading = new Set<string>();
const failedAt = new Map<string, number>();
const RETRY_MS = 30_000;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

async function load(coachId: string) {
  if (maps.has(coachId) || loading.has(coachId)) return;
  // Falhou há pouco (rede, ou migração ainda não aplicada): espera antes de tentar de novo.
  if (Date.now() - (failedAt.get(coachId) ?? 0) < RETRY_MS) return;
  loading.add(coachId);
  try {
    const { data, error } = await sb.from("coach_exercise_notes").select("exercise_key, notes").eq("coach_id", coachId);
    if (error) throw error;
    maps.set(coachId, new Map((data ?? []).map((r: { exercise_key: string; notes: string }) => [r.exercise_key, r.notes])));
    failedAt.delete(coachId);
    emit();
  } catch {
    // Não guarda a falha como "sem observações": a próxima tela/linha tenta de novo.
    failedAt.set(coachId, Date.now());
  } finally {
    loading.delete(coachId);
  }
}

/** Só para testes. */
export function __setExerciseNotes(coachId: string, entries: Record<string, string>) {
  maps.set(coachId, new Map(Object.entries(entries)));
  failedAt.delete(coachId);
  emit();
}

/** Só para testes. */
export function __resetExerciseNotes() {
  maps.clear(); loading.clear(); failedAt.clear();
  emit();
}

export function useExerciseNotes(coachId: string | null): { data: ExerciseNotesMap | undefined } {
  useEffect(() => { if (coachId) void load(coachId); }, [coachId]);
  const data = useSyncExternalStore(subscribe, () => (coachId ? maps.get(coachId) ?? EMPTY : EMPTY));
  return { data };
}

/** Erro do banco (objeto do PostgREST, não é Error) em texto que o coach entenda. */
export function describeSaveError(error: { code?: string; message?: string } | null | undefined): string {
  const code = error?.code ?? "";
  const msg = error?.message ?? "";
  if (code === "PGRST205" || code === "42P01" || /schema cache|does not exist/i.test(msg)) {
    return "A tabela de observações padrão ainda não existe no banco. Falta aplicar a atualização do banco no Lovable.";
  }
  if (code === "PGRST204" || /column/i.test(msg)) return "O banco está desatualizado para a observação padrão. Falta aplicar a atualização do banco no Lovable.";
  if (code === "42501" || /row-level security/i.test(msg)) return "Sem permissão para salvar a observação padrão nesta conta.";
  return msg ? `Não foi possível salvar a observação padrão: ${msg}` : "Não foi possível salvar a observação padrão.";
}

type MutateOpts = { onSuccess?: () => void; onError?: (e: unknown) => void };

export function useSaveExerciseNote(coachId: string | null) {
  const [isPending, setPending] = useState(false);
  const mutate = useCallback(async ({ ex, notes }: { ex: ExerciseIdentity; notes: string | null }, opts: MutateOpts = {}) => {
    try {
      if (!coachId) throw new Error("Sem coach");
      const keys = exerciseNoteKeys(ex);
      if (!keys.length) throw new Error("Escolha o exercício antes de salvar a observação.");
      const text = (notes ?? "").trim();
      if (text.length > EXERCISE_NOTE_MAX) throw new Error(`A observação padrão aceita até ${EXERCISE_NOTE_MAX} caracteres.`);
      setPending(true);
      const exerciseName = String(ex.name ?? "").trim().slice(0, 200) || null;
      // Grava pela chave do GIF e pelo nome: vale ao escolher da biblioteca e ao digitar o nome.
      const { error } = text
        ? await sb.from("coach_exercise_notes").upsert(
          keys.map((k) => ({ coach_id: coachId, exercise_key: k, exercise_name: exerciseName, notes: text })),
          { onConflict: "coach_id,exercise_key" },
        )
        : await sb.from("coach_exercise_notes").delete().eq("coach_id", coachId).in("exercise_key", keys);
      if (error) throw new Error(describeSaveError(error));
      const next = new Map(maps.get(coachId) ?? []);
      keys.forEach((k) => (text ? next.set(k, text) : next.delete(k)));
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
