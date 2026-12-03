import { describe, expect, it } from "vitest";
import { activityFactor, computeEnergyBase, macrosFromWeight, mifflinBmr } from "@/lib/energyBase";
import { buildStudentContext, parseSessionMinutes, ageFromBirth, parseHeightCm } from "@/lib/studentContext";

describe("base calórica", () => {
  it("TMB Mifflin-St Jeor para homem e mulher", () => {
    expect(mifflinBmr({ weightKg: 80, heightCm: 180, ageYears: 30, sex: "M" })).toBe(1780);
    expect(mifflinBmr({ weightKg: 60, heightCm: 165, ageYears: 30, sex: "F" })).toBe(1320);
    expect(mifflinBmr({ weightKg: 60, heightCm: null, ageYears: 30, sex: "F" })).toBeNull();
  });

  it("2 g/kg de proteína, 1 g/kg de gordura e 4 g/kg de carbo", () => {
    expect(macrosFromWeight(70)).toEqual({ protein: 140, fat: 70, carbs: 280, calories: 140 * 4 + 280 * 4 + 70 * 9 });
  });

  it("gasto pelos dias de treino e o que falta na anamnese", () => {
    expect(activityFactor(4)).toBe(1.55);
    const b = computeEnergyBase({ weightKg: 80, heightCm: 180, ageYears: 30, sex: "M" }, 4);
    expect(b.tdee).toBe(Math.round(1780 * 1.55));
    expect(computeEnergyBase({ weightKg: 70, heightCm: null, ageYears: null, sex: "F" }, 3).missing).toEqual(["altura", "idade"]);
  });
});

describe("dados do aluno para a base", () => {
  it("lê altura, idade, sexo e tempo por treino da anamnese", () => {
    const ctx = buildStudentContext({
      anamnesis: { payload: { peso: "72", altura: "1,75", data_nasc: "1995-01-10", gender: "M", duracao_sessao: "Tenho no máximo 60 minutos" } },
      lastCheckin: null,
    });
    expect(ctx).toMatchObject({ weightKg: 72, heightCm: 175, sex: "M", sessionMinutes: 60 });
    expect(ctx.ageYears).toBeGreaterThanOrEqual(30);
  });
  it("parsers", () => {
    expect(parseSessionMinutes("1h30")).toBe(90);
    expect(parseSessionMinutes("45 min")).toBe(45);
    expect(parseSessionMinutes("livre")).toBeNull();
    expect(ageFromBirth("15/12/1990", new Date(2026, 11, 3))).toBe(35);
    expect(parseHeightCm("172")).toBe(172);
  });
});
