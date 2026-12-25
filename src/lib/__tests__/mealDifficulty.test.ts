import { beforeEach, describe, expect, it } from "vitest";
import { clearDifficulties, summarizeDifficulties, toggleDifficulty } from "@/lib/mealDifficulty";

beforeEach(() => localStorage.clear());

describe("dificuldade por refeição", () => {
  it("resume por refeição, contando os dias", () => {
    toggleDifficulty("a", "Almoço", "Sem tempo", "2026-12-01");
    toggleDifficulty("a", "Almoço", "Sem tempo", "2026-12-02");
    toggleDifficulty("a", "Almoço", "Fome", "2026-12-02");
    toggleDifficulty("a", "Jantar", "Muita quantidade", "2026-12-02");
    expect(summarizeDifficulties("a")).toEqual([
      "Almoço: sem tempo (2 dias), fome (1 dia)",
      "Jantar: muita quantidade (1 dia)",
    ]);
    expect(summarizeDifficulties("outra")).toEqual([]);
  });

  it("tocar de novo desmarca, e o envio limpa", () => {
    expect(toggleDifficulty("a", "Almoço", "Fome", "2026-12-01")).toEqual(["Fome"]);
    expect(toggleDifficulty("a", "Almoço", "Fome", "2026-12-01")).toEqual([]);
    toggleDifficulty("a", "Almoço", "Fome", "2026-12-01");
    clearDifficulties("a");
    expect(summarizeDifficulties("a")).toEqual([]);
  });
});
