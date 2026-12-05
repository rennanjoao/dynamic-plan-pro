/**
 * Observação e áudio padrão por exercício (coach_exercise_notes, privado do coach).
 * Chaves: gifKey do exercício (quando veio da biblioteca) e o nome normalizado.
 * Ao puxar o exercício para qualquer aluno, a observação e o áudio salvos já vêm
 * preenchidos (só em campo vazio; vale para novos treinos).
 *
 * Cache simples por coach (mesmo padrão de prescriptionMemory), para o construtor
 * funcionar em qualquer tela — inclusive fora de um QueryClientProvider.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { sb } from "@/integrations/supabase/untyped";
import { toExerciseKey } from "@/lib/workoutTypes";

export interface ExerciseDefault {
  notes: string | null;
  audioPath: string | null;
  /** Nome legível (para a tela "Minhas observações padrão"). */
  name: string | null;
  updatedAt: string | null;
}
export type ExerciseNotesMap = Map<string, ExerciseDefault>;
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
  for (const k of exerciseNoteKeys(ex)) { const n = map.get(k)?.notes; if (n) return n; }
  return null;
}

export function findSavedAudio(map: ExerciseNotesMap | undefined, ex: ExerciseIdentity): string | null {
  if (!map) return null;
  for (const k of exerciseNoteKeys(ex)) { const a = map.get(k)?.audioPath; if (a) return a; }
  return null;
}

/**
 * Valor do campo quando o exercício da linha muda (escolhido da lista ou digitado).
 * O padrão acompanha o exercício: campo vazio recebe o padrão do novo exercício;
 * valor que era o padrão do exercício anterior é trocado (ou limpo). O que o coach
 * escreveu/gravou à mão nunca é mexido. Retorna null quando não há o que mudar.
 */
function followDefault(current: string | null | undefined, prevDefault: string | null, nextDefault: string | null): string | null {
  const cur = String(current ?? "").trim();
  if (cur && cur !== prevDefault) return null;
  const next = nextDefault ?? "";
  return next === cur ? null : next;
}

export function noteOnExerciseChange(
  map: ExerciseNotesMap | undefined,
  currentNotes: string | null | undefined,
  prev: ExerciseIdentity | null,
  next: ExerciseIdentity,
): string | null {
  return followDefault(currentNotes, prev ? findSavedNote(map, prev) : null, findSavedNote(map, next));
}

/** Mesmo que noteOnExerciseChange, para o áudio. "" = tirar o áudio da linha. */
export function audioOnExerciseChange(
  map: ExerciseNotesMap | undefined,
  currentAudio: string | null | undefined,
  prev: ExerciseIdentity | null,
  next: ExerciseIdentity,
): string | null {
  return followDefault(currentAudio, prev ? findSavedAudio(map, prev) : null, findSavedAudio(map, next));
}

/** Preenche obs e áudio vazios dos exercícios com os padrões (ex.: ao aplicar um modelo de treino). */
export function fillDefaultNotes<E extends ExerciseIdentity & { notes?: string | null; audioPath?: string | null }>(
  exercises: E[],
  map: ExerciseNotesMap | undefined,
): E[] {
  if (!map?.size) return exercises;
  return exercises.map((ex) => withExerciseDefaults(ex, map));
}

/** Um exercício com obs/áudio padrão nos campos que estão vazios. */
export function withExerciseDefaults<E extends ExerciseIdentity & { notes?: string | null; audioPath?: string | null }>(
  ex: E,
  map: ExerciseNotesMap | undefined,
): E {
  const patch: { notes?: string; audioPath?: string } = {};
  if (!String(ex.notes ?? "").trim()) { const n = findSavedNote(map, ex); if (n) patch.notes = n; }
  if (!String(ex.audioPath ?? "").trim()) { const a = findSavedAudio(map, ex); if (a) patch.audioPath = a; }
  return Object.keys(patch).length ? { ...ex, ...patch } : ex;
}

/** Padrões agrupados por exercício (o mesmo padrão fica gravado na chave do GIF e na do nome). */
export interface ExerciseDefaultGroup extends ExerciseDefault { id: string; keys: string[] }

export function groupExerciseDefaults(map: ExerciseNotesMap | undefined): ExerciseDefaultGroup[] {
  const groups = new Map<string, ExerciseDefaultGroup>();
  for (const [key, d] of map ?? []) {
    // Id estável (pelo nome): editar a obs não troca a linha da lista.
    const id = d.name ? `n:${toExerciseKey(d.name.trim())}` : `k:${key}`;
    const g = groups.get(id);
    if (g) {
      g.keys.push(key);
      if (!g.notes && d.notes) g.notes = d.notes;
      if (!g.audioPath && d.audioPath) g.audioPath = d.audioPath;
      if ((d.updatedAt ?? "") > (g.updatedAt ?? "")) g.updatedAt = d.updatedAt;
    } else {
      groups.set(id, { ...d, id, keys: [key] });
    }
  }
  return [...groups.values()].sort((a, b) =>
    (a.name ?? a.keys[0]).localeCompare(b.name ?? b.keys[0], "pt-BR", { sensitivity: "base" }));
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

type Row = { exercise_key: string; exercise_name?: string | null; notes?: string | null; audio_path?: string | null; updated_at?: string | null };
const toEntry = (r: Row): ExerciseDefault => ({
  notes: r.notes || null,
  audioPath: r.audio_path || null,
  name: r.exercise_name || null,
  updatedAt: r.updated_at || null,
});

async function load(coachId: string) {
  if (maps.has(coachId) || loading.has(coachId)) return;
  // Falhou há pouco (rede, ou migração ainda não aplicada): espera antes de tentar de novo.
  if (Date.now() - (failedAt.get(coachId) ?? 0) < RETRY_MS) return;
  loading.add(coachId);
  try {
    let res = await sb.from("coach_exercise_notes").select("exercise_key, exercise_name, notes, audio_path, updated_at").eq("coach_id", coachId);
    // Banco ainda sem a coluna do áudio: segue só com as observações.
    if (res.error && /audio_path/i.test(String(res.error.message ?? ""))) {
      res = await sb.from("coach_exercise_notes").select("exercise_key, exercise_name, notes, updated_at").eq("coach_id", coachId);
    }
    if (res.error) throw res.error;
    maps.set(coachId, new Map(((res.data ?? []) as Row[]).map((r) => [r.exercise_key, toEntry(r)])));
    failedAt.delete(coachId);
    emit();
  } catch {
    // Não guarda a falha como "sem observações": a próxima tela/linha tenta de novo.
    failedAt.set(coachId, Date.now());
  } finally {
    loading.delete(coachId);
  }
}

/** Só para testes. Aceita só o texto da obs ou o padrão completo. */
export function __setExerciseNotes(coachId: string, entries: Record<string, string | Partial<ExerciseDefault>>) {
  maps.set(coachId, new Map(Object.entries(entries).map(([k, v]) => [k, typeof v === "string"
    ? { notes: v, audioPath: null, name: null, updatedAt: null }
    : { notes: null, audioPath: null, name: null, updatedAt: null, ...v }])));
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
  if (code === "PGRST204" || code === "23502" || code === "23514" || /column/i.test(msg)) {
    return "O banco está desatualizado para a observação/áudio padrão. Falta rodar o SQL de atualização.";
  }
  if (code === "42501" || /row-level security/i.test(msg)) return "Sem permissão para salvar a observação padrão nesta conta.";
  return msg ? `Não foi possível salvar a observação padrão: ${msg}` : "Não foi possível salvar a observação padrão.";
}

/**
 * Grava o padrão do exercício. `notes`/`audioPath` undefined = mantém o que já está;
 * null = remove. Sem obs e sem áudio, as linhas do exercício são apagadas.
 * `keys` substitui as chaves do exercício (tela de gestão: o grupo já sabe as suas).
 */
export async function saveExerciseDefault(
  coachId: string,
  params: { ex?: ExerciseIdentity; keys?: string[]; name?: string | null; notes?: string | null; audioPath?: string | null },
): Promise<void> {
  const keys = params.keys?.length ? params.keys : exerciseNoteKeys(params.ex ?? {});
  if (!keys.length) throw new Error("Escolha o exercício antes de salvar a observação.");
  const map = maps.get(coachId);
  const current = keys.map((k) => map?.get(k)).find(Boolean);
  const notes = params.notes === undefined ? current?.notes ?? null : (params.notes ?? "").trim() || null;
  const audioPath = params.audioPath === undefined ? current?.audioPath ?? null : params.audioPath || null;
  if (notes && notes.length > EXERCISE_NOTE_MAX) throw new Error(`A observação padrão aceita até ${EXERCISE_NOTE_MAX} caracteres.`);
  const exerciseName = (params.name ?? params.ex?.name ?? current?.name ?? "").trim().slice(0, 200) || null;

  // Grava pela chave do GIF e pelo nome: vale ao escolher da biblioteca e ao digitar o nome.
  const { error } = notes || audioPath
    ? await sb.from("coach_exercise_notes").upsert(
      keys.map((k) => ({ coach_id: coachId, exercise_key: k, exercise_name: exerciseName, notes, ...(audioPath || params.audioPath !== undefined ? { audio_path: audioPath } : {}) })),
      { onConflict: "coach_id,exercise_key" },
    )
    : await sb.from("coach_exercise_notes").delete().eq("coach_id", coachId).in("exercise_key", keys);
  if (error) throw new Error(describeSaveError(error));
  const next = new Map(maps.get(coachId) ?? []);
  const now = new Date().toISOString();
  keys.forEach((k) => (notes || audioPath
    ? next.set(k, { notes, audioPath, name: exerciseName, updatedAt: now })
    : next.delete(k)));
  maps.set(coachId, next);
  emit();
}

type MutateOpts = { onSuccess?: () => void; onError?: (e: unknown) => void };

/** Salva/remove só a observação padrão (o áudio padrão do exercício fica como está). */
export function useSaveExerciseNote(coachId: string | null) {
  const save = useSaveExerciseDefault(coachId);
  const mutate = useCallback((
    { ex, notes }: { ex: ExerciseIdentity; notes: string | null },
    opts: MutateOpts = {},
  ) => save.mutate({ ex, notes }, opts), [save]);
  return { mutate, isPending: save.isPending };
}

export function useSaveExerciseDefault(coachId: string | null) {
  const [isPending, setPending] = useState(false);
  const mutate = useCallback(async (
    params: { ex?: ExerciseIdentity; keys?: string[]; name?: string | null; notes?: string | null; audioPath?: string | null },
    opts: MutateOpts = {},
  ) => {
    try {
      if (!coachId) throw new Error("Sem coach");
      setPending(true);
      await saveExerciseDefault(coachId, params);
      opts.onSuccess?.();
    } catch (e) {
      opts.onError?.(e);
    } finally {
      setPending(false);
    }
  }, [coachId]);
  return { mutate, isPending };
}
