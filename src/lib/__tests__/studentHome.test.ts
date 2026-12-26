import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  calcStreak, doneWorkoutDates, guidelinesSignature, nextMeal, readSeenGuidelines, saveSeenGuidelines,
  weekDates, weekStart, weeklyTrainingCounts,
} from "../studentHome";

describe("doneWorkoutDates", () => {
  it("junta treino concluído no Modo Treino com o confirmado no botão", () => {
    expect(doneWorkoutDates(
      [{ completed_at: "2026-12-24T12:00:00Z" }, { completed_at: null }],
      [{ started_at: "2026-12-26T12:00:00Z" }],
    )).toEqual(["2026-12-24T12:00:00Z", "2026-12-26T12:00:00Z"]);
  });
  it("aceita listas ainda não carregadas", () => {
    expect(doneWorkoutDates(undefined, undefined)).toEqual([]);
  });
});

describe("calcStreak", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-26T15:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); });

  it("conta dias seguidos até hoje, sem contar o mesmo dia duas vezes", () => {
    expect(calcStreak(["2026-12-26T12:00:00Z", "2026-12-26T13:00:00Z", "2026-12-25T12:00:00Z"])).toBe(2);
  });
  it("zera quando o último treino é de antes de ontem", () => {
    expect(calcStreak(["2026-12-23T12:00:00Z"])).toBe(0);
  });
});

describe("guidelinesSignature", () => {
  it("é nula quando não há o que ler", () => {
    expect(guidelinesSignature(null)).toBeNull();
    expect(guidelinesSignature({ guidelines: { diet: "  " }, supplements: [] })).toBeNull();
  });
  it("só muda quando o conteúdo muda", () => {
    const base = { guidelines: { diet: "Beber água" }, supplements: [], meals: [1] };
    expect(guidelinesSignature(base)).toBe(guidelinesSignature({ ...base, meals: [2] }));
    expect(guidelinesSignature(base)).not.toBe(guidelinesSignature({ ...base, guidelines: { diet: "Beber mais água" } }));
  });
});

describe("diretrizes vistas", () => {
  it("fica guardado por aluna", () => {
    saveSeenGuidelines("aluna-1", "abc");
    expect(readSeenGuidelines("aluna-1")).toBe("abc");
    expect(readSeenGuidelines("aluna-2")).toBeNull();
  });
});

describe("semana da tela inicial", () => {
  const sabado = new Date(2026, 11, 26, 10, 0);

  it("vai de segunda a domingo", () => {
    const dias = weekDates(sabado);
    expect(dias.map((d) => d.getDate())).toEqual([21, 22, 23, 24, 25, 26, 27]);
    expect(weekStart(new Date(2026, 11, 27)).getDate()).toBe(21);
  });

  it("conta dias treinados nas últimas 4 semanas, sem repetir o mesmo dia", () => {
    expect(weeklyTrainingCounts(
      ["2026-12-26T12:00:00", "2026-12-26T18:00:00", "2026-12-21T12:00:00", "2026-12-20T12:00:00", "2026-11-01T12:00:00"],
      sabado,
    )).toEqual([0, 0, 1, 2]);
  });
});

describe("nextMeal", () => {
  const meals = [
    { name: "Almoço", time: "12:30", day_type: "all" },
    { name: "Pré-treino", time: "17:00", day_type: "training" },
    { name: "Lanche", time: "16:00", day_type: "rest" },
    { name: "Sem hora", time: "" },
  ];

  it("mostra a próxima refeição do tipo do dia", () => {
    const tarde = new Date(2026, 11, 26, 14, 0);
    expect(nextMeal(meals, "training", tarde)).toEqual({ name: "Pré-treino", time: "17:00" });
    expect(nextMeal(meals, "rest", tarde)).toEqual({ name: "Lanche", time: "16:00" });
  });

  it("não inventa quando não há próxima com horário", () => {
    expect(nextMeal(meals, "rest", new Date(2026, 11, 26, 22, 0))).toBeNull();
    expect(nextMeal(undefined, "rest")).toBeNull();
  });
});
