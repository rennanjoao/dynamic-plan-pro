// src/lib/exerciseGroups.ts
//
// Bi-set (e tri-set): exercícios de força seguidos no treino que o aluno faz
// em sequência, sem descanso entre eles; descansa só depois do último.
//
// Modelo: cada exercício do grupo tem o mesmo `groupId`. Vale só para
// exercícios de força VIZINHOS (na ordem da força, a mobilidade não conta).
// Um `groupId` que ficou sozinho (o parceiro foi apagado, arrastado para
// longe ou virou mobilidade) não forma grupo e é limpo ao salvar.

import { isMobilityExercise } from "@/lib/protocolSchema";

type Ex = { groupId?: string | null } & Record<string, unknown>;

export const MAX_GROUP_SIZE = 4;

export function groupLabel(size: number): string {
  return size === 2 ? "Bi-set" : size === 3 ? "Tri-set" : "Série gigante";
}

export function newGroupId(): string {
  return `g_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export interface GroupRun { start: number; end: number; groupId: string | null }

/** Blocos de uma lista (já só de força): grupo = 2+ vizinhos com o mesmo groupId. */
export function groupRuns<T extends { groupId?: string | null }>(list: T[]): GroupRun[] {
  const runs: GroupRun[] = [];
  let i = 0;
  while (i < list.length) {
    const gid = list[i]?.groupId || null;
    let j = i;
    if (gid) while (j + 1 < list.length && list[j + 1]?.groupId === gid && j + 1 - i < MAX_GROUP_SIZE) j++;
    runs.push({ start: i, end: j, groupId: j > i ? gid : null });
    i = j + 1;
  }
  return runs;
}

export interface GroupInfo { start: number; end: number; pos: number; size: number; groupId: string }

/** Onde o exercício `idx` está no seu grupo (null = não está em bi-set). */
export function groupInfoAt<T extends { groupId?: string | null }>(list: T[], idx: number): GroupInfo | null {
  for (const r of groupRuns(list)) {
    if (idx >= r.start && idx <= r.end) {
      return r.groupId ? { start: r.start, end: r.end, pos: idx - r.start, size: r.end - r.start + 1, groupId: r.groupId } : null;
    }
  }
  return null;
}

/** Limpa groupId que não forma grupo (sozinho ou na mobilidade). Mantém a mesma referência se nada mudar. */
export function normalizeExerciseGroups<T extends Ex>(exercises: T[]): T[] {
  const strengthIdx: number[] = [];
  exercises.forEach((ex, i) => { if (!isMobilityExercise(ex as never)) strengthIdx.push(i); });
  const strength = strengthIdx.map((i) => exercises[i]);
  const keep = new Set<number>();
  for (const r of groupRuns(strength)) if (r.groupId) for (let k = r.start; k <= r.end; k++) keep.add(strengthIdx[k]);
  let changed = false;
  const out = exercises.map((ex, i) => {
    if (!ex?.groupId || keep.has(i)) return ex;
    changed = true;
    const { groupId: _drop, ...rest } = ex;
    return rest as T;
  });
  return changed ? out : exercises;
}

/**
 * Junta o exercício de força `si` com o próximo de força. Se algum dos dois já
 * está num grupo, o outro entra nele (até 4). Índices são da lista de força.
 */
export function linkWithNext<T extends Ex>(exercises: T[], si: number): T[] {
  const strengthIdx: number[] = [];
  exercises.forEach((ex, i) => { if (!isMobilityExercise(ex as never)) strengthIdx.push(i); });
  const a = strengthIdx[si];
  const b = strengthIdx[si + 1];
  if (a === undefined || b === undefined) return exercises;
  const gid = exercises[a].groupId || exercises[b].groupId || newGroupId();
  const oldB = exercises[b].groupId;
  return exercises.map((ex, i) => {
    if (i === a || i === b) return { ...ex, groupId: gid };
    // O próximo já estava num grupo: o grupo dele vem junto.
    if (oldB && oldB !== gid && ex.groupId === oldB) return { ...ex, groupId: gid };
    return ex;
  });
}

/** Desfaz o grupo inteiro. */
export function unlinkGroup<T extends Ex>(exercises: T[], groupId: string): T[] {
  return exercises.map((ex) => {
    if (ex.groupId !== groupId) return ex;
    const { groupId: _drop, ...rest } = ex;
    return rest as T;
  });
}

// ── Modo Treino ──────────────────────────────────────────────────────────────

/**
 * Depois de uma série do exercício `idx`: no bi-set, vai direto para o próximo
 * do grupo que ainda tem série (sem descanso). Se não houver, descansa.
 */
export function nextAfterSet(info: GroupInfo | null, idx: number, hasSetsLeft: (i: number) => boolean): { goTo: number } | { rest: true } {
  if (!info) return { rest: true };
  for (let i = idx + 1; i <= info.end; i++) if (hasSetsLeft(i)) return { goTo: i };
  return { rest: true };
}

/** Fim do descanso no bi-set: volta para o primeiro do grupo que ainda tem série (null = grupo terminado). */
export function nextAfterRest(info: GroupInfo | null, hasSetsLeft: (i: number) => boolean): number | null {
  if (!info) return null;
  for (let i = info.start; i <= info.end; i++) if (hasSetsLeft(i)) return i;
  return null;
}

// ── Arrastar um exercício para cima do outro ─────────────────────────────────

/**
 * Soltou o exercício de força `from` em cima do `onto` (índices da lista de
 * força): o arrastado vai para logo depois do outro (ou do fim do grupo dele)
 * e os dois viram bi-set (ou o arrastado entra no grupo existente, até 4).
 * Devolve a nova ordem da lista de força, ou null se não der para juntar.
 */
export function dropOntoForGroup<T extends Ex>(strength: T[], from: number, onto: number): T[] | null {
  if (from === onto || !strength[from] || !strength[onto]) return null;
  const target = strength[onto];
  const info = groupInfoAt(strength, onto);
  if (info && info.size >= MAX_GROUP_SIZE && strength[from].groupId !== info.groupId) return null;
  const gid = info?.groupId || target.groupId || newGroupId();
  const moving = { ...strength[from], groupId: gid } as T;
  const rest = strength.filter((_, i) => i !== from);
  const targetPos = rest.indexOf(target);
  // Fim do grupo do alvo, já sem o arrastado.
  let insertAt = targetPos + 1;
  while (insertAt < rest.length && info && rest[insertAt]?.groupId === info.groupId) insertAt++;
  const out = [...rest.slice(0, insertAt), moving, ...rest.slice(insertAt)];
  return out.map((ex) => (ex === target && ex.groupId !== gid ? ({ ...ex, groupId: gid } as T) : ex));
}

/**
 * Descansos do grupo: `between` = o que o coach pôs nos exercícios do meio
 * (vazio/0 = sem descanso entre eles); `after` = o do último (para recomeçar).
 */
export function groupRests(rawRests: Array<string | null | undefined>, info: GroupInfo, afterResolved?: string | null): { between: string | null; after: string | null } {
  const clean = (v: unknown) => {
    const t = String(v ?? "").trim();
    return !t || /^0+\s*(s|seg|segundos?)?$/i.test(t) ? null : t;
  };
  let between: string | null = null;
  for (let i = info.start; i < info.end && !between; i++) between = clean(rawRests[i]);
  return { between, after: clean(afterResolved ?? rawRests[info.end]) };
}
