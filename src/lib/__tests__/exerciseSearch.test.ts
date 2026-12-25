import { describe, expect, it } from "vitest";
import { scoreExerciseName } from "@/lib/exerciseSearch";

const hit = (q: string, name: string) => scoreExerciseName(q, [name]) >= 0;

describe("busca de exercício", () => {
  it("acha com as palavras fora de ordem ou sem a preposição", () => {
    expect(hit("supino halter", "Supino reto com halteres")).toBe(true);
    expect(hit("halter supino", "Supino inclinado com halter")).toBe(true);
    expect(hit("extensora cadeira", "Cadeira extensora")).toBe(true);
    expect(hit("remada dumbbell", "Remada unilateral com halteres")).toBe(true);
  });

  it("vale enquanto ainda está digitando, sem acento", () => {
    expect(hit("elev pelv", "Elevação pélvica na máquina")).toBe(true);
    expect(hit("tríc cord", "Tríceps na corda")).toBe(true);
    expect(hit("gluteos cabo", "Glúteo no cabo")).toBe(true);
  });

  it("não casa o que não tem todas as palavras", () => {
    expect(hit("supino barra", "Supino reto com halteres")).toBe(false);
    expect(hit("agachamento", "Cadeira extensora")).toBe(false);
  });

  it("o nome igual vem antes do que só começa igual, e este antes do fora de ordem", () => {
    const exact = scoreExerciseName("supino reto", ["Supino reto"]);
    const starts = scoreExerciseName("supino reto", ["Supino reto com halteres"]);
    const loose = scoreExerciseName("reto supino", ["Supino reto com halteres"]);
    expect(exact).toBeGreaterThan(starts);
    expect(starts).toBeGreaterThan(loose);
    expect(loose).toBeGreaterThanOrEqual(0);
  });

  it("aceita os apelidos", () => {
    expect(scoreExerciseName("stiff", ["levantamento_terra_romeno", "Terra romeno", "stiff"])).toBe(100);
  });
});
