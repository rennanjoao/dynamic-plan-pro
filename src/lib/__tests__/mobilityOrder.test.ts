import { describe, expect, it } from "vitest";
import { moveDayExercise } from "../mobilityOrder";

const ex = (id: string, mob = false, extra: Record<string, unknown> = {}) => ({ __id: id, name: id, is_mobility: mob, ...extra });
const idOf = (e: { __id: string }) => e.__id;
const names = (l: Array<{ __id: string }> | null) => l?.map((e) => e.__id);

describe("moveDayExercise", () => {
  const day = [ex("m1", true), ex("m2", true), ex("a"), ex("b", false, { groupId: "g" }), ex("c", false, { groupId: "g" })];

  it("reordena dentro da mobilidade", () => {
    expect(names(moveDayExercise(day, idOf, "m2", { kind: "row", id: "m1", after: false }))).toEqual(["m2", "m1", "a", "b", "c"]);
  });

  it("exercício de força solto na mobilidade vira mobilidade na posição solta e sai do bi-set", () => {
    const next = moveDayExercise(day, idOf, "b", { kind: "row", id: "m1", after: true })!;
    expect(names(next)).toEqual(["m1", "b", "m2", "a", "c"]);
    expect(next[1]).toMatchObject({ is_mobility: true });
    expect(next[1]).not.toHaveProperty("groupId");
  });

  it("solto na área da mobilidade (vazia ou fechada) entra no fim dela", () => {
    const next = moveDayExercise([ex("a"), ex("b")], idOf, "b", { kind: "mobility-zone" })!;
    expect(names(next)).toEqual(["b", "a"]);
    expect(next[0]).toMatchObject({ is_mobility: true });
  });

  it("mobilidade solta entre os de força volta a ser força", () => {
    const next = moveDayExercise(day, idOf, "m1", { kind: "row", id: "a", after: true })!;
    expect(names(next)).toEqual(["m2", "a", "m1", "b", "c"]);
    expect(next[2]).toMatchObject({ is_mobility: false });
  });

  it("nada muda quando solta no mesmo lugar", () => {
    expect(moveDayExercise(day, idOf, "a", { kind: "row", id: "a", after: false })).toBeNull();
    expect(moveDayExercise(day, idOf, "m1", { kind: "row", id: "m2", after: false })).toBeNull();
  });

  it("mobilidade reconhecida pelo nome (sem marcação) continua sendo mobilidade ao reordenar", () => {
    const legacy = [{ __id: "x", name: "Mobilidade de quadril" }, { __id: "y", name: "Alongamento posterior" }, ex("a")];
    expect(names(moveDayExercise(legacy, idOf, "y", { kind: "row", id: "x", after: false }))).toEqual(["y", "x", "a"]);
  });
});
