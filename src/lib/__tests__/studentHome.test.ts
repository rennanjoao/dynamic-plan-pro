import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { calcStreak, doneWorkoutDates, guidelinesSignature, readSeenGuidelines, saveSeenGuidelines } from "../studentHome";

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
