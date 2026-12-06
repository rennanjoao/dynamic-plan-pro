import { describe, expect, it } from "vitest";
import {
  groupInfoAt, groupRuns, linkWithNext, nextAfterRest, nextAfterSet, normalizeExerciseGroups, unlinkGroup,
} from "@/lib/exerciseGroups";
import { applyDayExercisesChange } from "@/lib/workoutExerciseOps";
import { estimateWorkout } from "@/lib/workoutDuration";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";

const ex = (name: string, groupId?: string, extra: Record<string, unknown> = {}) => ({ __id: name, name, ...(groupId ? { groupId } : {}), ...extra });

describe("bi-set: regras", () => {
  it("grupo = vizinhos com o mesmo groupId; sozinho não é grupo", () => {
    const list = [ex("Supino", "g"), ex("Crucifixo", "g"), ex("Rosca", "h"), ex("Tríceps")];
    expect(groupRuns(list)).toEqual([
      { start: 0, end: 1, groupId: "g" }, { start: 2, end: 2, groupId: null }, { start: 3, end: 3, groupId: null },
    ]);
    expect(groupInfoAt(list, 1)).toEqual({ start: 0, end: 1, pos: 1, size: 2, groupId: "g" });
    expect(groupInfoAt(list, 2)).toBeNull();
  });

  it("juntar com o próximo, crescer para tri-set e separar", () => {
    let list: Array<Record<string, unknown>> = [ex("A"), ex("B"), ex("C")];
    list = linkWithNext(list, 0);
    expect(list[0].groupId).toBeTruthy();
    expect(list[1].groupId).toBe(list[0].groupId);
    list = linkWithNext(list, 1);
    expect(groupInfoAt(list as never[], 2)?.size).toBe(3);
    list = unlinkGroup(list, String(list[0].groupId));
    expect(list.every((e) => !("groupId" in e))).toBe(true);
  });

  it("a mobilidade não conta: junta com o próximo de força", () => {
    const list = linkWithNext([ex("A"), ex("Mob", undefined, { is_mobility: true }), ex("B")], 0);
    expect(list[2].groupId).toBe(list[0].groupId);
    expect(list[1].groupId).toBeUndefined();
  });

  it("parceiro apagado: o que sobrou deixa de ser bi-set (ao salvar o dia)", () => {
    expect(normalizeExerciseGroups([ex("A", "g"), ex("B")])).toEqual([{ __id: "A", name: "A" }, ex("B")]);
    const same = [ex("A", "g"), ex("B", "g")];
    expect(normalizeExerciseGroups(same)).toBe(same);
    const payload = ProtocolPayloadSchema.parse({
      setup: { split: "A", mealsCount: 4, carbCycle: false },
      workouts: [{ key: "A", exercises: [ex("A", "g"), ex("B", "g"), ex("C")] }],
    });
    const next = applyDayExercisesChange(payload, 0, [payload.workouts[0].exercises[0], payload.workouts[0].exercises[2]]);
    expect(next.workouts[0].exercises.map((e) => e.groupId)).toEqual([undefined, undefined]);
  });

  it("Modo Treino: vai direto ao próximo do grupo; descansa no último; volta ao primeiro", () => {
    const info = { start: 0, end: 1, pos: 0, size: 2, groupId: "g" };
    expect(nextAfterSet(info, 0, () => true)).toEqual({ goTo: 1 });
    expect(nextAfterSet({ ...info, pos: 1 }, 1, () => true)).toEqual({ rest: true });
    expect(nextAfterSet(info, 0, (i) => i !== 1)).toEqual({ rest: true }); // o 2º já acabou as séries
    expect(nextAfterSet(null, 0, () => true)).toEqual({ rest: true });
    expect(nextAfterRest(info, () => true)).toBe(0);
    expect(nextAfterRest(info, (i) => i === 1)).toBe(1);
    expect(nextAfterRest(info, () => false)).toBeNull();
  });

  it("duração: no bi-set não conta descanso entre os exercícios", () => {
    const solo = estimateWorkout([ex("A", undefined, { sets: "3", reps: "10", rest: "60s" }), ex("B", undefined, { sets: "3", reps: "10", rest: "60s" })]);
    const biset = estimateWorkout([ex("A", "g", { sets: "3", reps: "10", rest: "" }), ex("B", "g", { sets: "3", reps: "10", rest: "60s" })]);
    expect(biset.minMinutes).toBeLessThan(solo.minMinutes);
  });

  it("o protocolo guarda o groupId", () => {
    const p = ProtocolPayloadSchema.parse({ setup: { split: "A", mealsCount: 4, carbCycle: false }, workouts: [{ key: "A", exercises: [ex("A", "g")] }] });
    expect(p.workouts[0].exercises[0].groupId).toBe("g");
  });
});

import { dropOntoForGroup, groupRests } from "@/lib/exerciseGroups";

describe("bi-set: arrastar e descanso entre eles", () => {
  it("soltar um exercício em cima do outro: vai para logo depois dele e vira bi-set", () => {
    const list = [ex("A"), ex("B"), ex("C"), ex("D")];
    const out = dropOntoForGroup(list, 3, 0)!;
    expect(out.map((e) => e.name)).toEqual(["A", "D", "B", "C"]);
    expect(out[0].groupId).toBeTruthy();
    expect(out[1].groupId).toBe(out[0].groupId);
    expect(out[2].groupId).toBeUndefined();
    // arrastar para cima de quem já está em bi-set: entra no fim do grupo (tri-set)
    const tri = dropOntoForGroup(out, 3, 0)!;
    expect(tri.map((e) => e.name)).toEqual(["A", "D", "C", "B"]);
    expect(new Set(tri.slice(0, 3).map((e) => e.groupId)).size).toBe(1);
    expect(dropOntoForGroup(list, 1, 1)).toBeNull();
  });

  it("descanso entre eles vem dos do meio; o do último é para recomeçar", () => {
    const info = { start: 0, end: 1, pos: 0, size: 2, groupId: "g" };
    expect(groupRests(["20s", "40s"], info)).toEqual({ between: "20s", after: "40s" });
    expect(groupRests(["", "60s"], info)).toEqual({ between: null, after: "60s" });
    expect(groupRests(["0", "60s"], info, "90s")).toEqual({ between: null, after: "90s" });
  });
});
