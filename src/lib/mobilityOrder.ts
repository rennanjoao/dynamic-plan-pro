import { isMobilityExercise } from "@/lib/protocolSchema";

/** Onde o exercício arrastado foi solto. */
export type DayDropTarget =
  | { kind: "row"; id: string; after: boolean }
  | { kind: "mobility-zone" };

type Ex = Record<string, unknown> & { groupId?: string };

/**
 * Arrastar entre Mobilidade e Força (e reordenar dentro de cada uma).
 *
 * - Soltar dentro da mesma lista: muda só a ordem.
 * - Soltar um exercício de força na mobilidade: vira mobilidade (sai do bi-set)
 *   e entra na posição em que foi solto.
 * - Soltar uma mobilidade entre os de força: vira exercício de força.
 *
 * Devolve a lista do dia com a mobilidade primeiro (é como o aluno vê) ou
 * `null` quando não há o que mudar.
 */
export function moveDayExercise<T extends Ex>(
  exercises: T[],
  idOf: (ex: T, index: number) => string,
  activeId: string,
  target: DayDropTarget,
): T[] | null {
  const tagged = exercises.map((ex, i) => ({ ex, id: idOf(ex, i), mob: isMobilityExercise(ex) }));
  const from = tagged.find((t) => t.id === activeId);
  if (!from) return null;

  let toMob: boolean;
  let anchorId: string | null = null;
  let after = false;
  if (target.kind === "mobility-zone") {
    toMob = true;
  } else {
    const over = tagged.find((t) => t.id === target.id);
    if (!over || over.id === from.id) return null;
    toMob = over.mob;
    anchorId = over.id;
    after = target.after;
  }

  const mob = tagged.filter((t) => t.mob && t.id !== from.id);
  const str = tagged.filter((t) => !t.mob && t.id !== from.id);
  const list = toMob ? mob : str;
  let at = list.length;
  if (anchorId) {
    const k = list.findIndex((t) => t.id === anchorId);
    at = k < 0 ? list.length : k + (after ? 1 : 0);
  }

  let moved = from.ex;
  if (from.mob !== toMob) {
    moved = { ...from.ex, is_mobility: toMob } as T;
    if (toMob) delete (moved as Ex).groupId;
  }
  list.splice(at, 0, { ...from, ex: moved, mob: toMob });

  const next = [...mob, ...str].map((t) => t.ex);
  const same = next.length === exercises.length && next.every((ex, i) => ex === exercises[i]);
  return same ? null : next;
}
