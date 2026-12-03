/**
 * energyBase.ts — ponto de partida calórico do aluno no construtor.
 *
 * - Basal (TMB): Mifflin-St Jeor, com peso, altura, idade e sexo da anamnese.
 * - Gasto estimado: basal × fator de atividade pelos dias de treino da semana.
 * - Sugestão de macros por kg (padrão do Rennan): proteína 2 g/kg,
 *   gordura 1 g/kg, carbo 4 g/kg; kcal = 4P + 4C + 9G.
 *
 * É só a base: o coach faz os ajustes finos em cima.
 */
import type { ProtocolPayload } from "@/lib/protocolSchema";
import { trainingDaysFromWeek } from "@/lib/weekTraining";

/** Dias de treino: da semana montada no Treino; senão o número do setup. */
export function trainingDaysOf(payload: Pick<ProtocolPayload, "weekDays" | "workouts" | "setup">): number {
  const fromWeek = trainingDaysFromWeek(payload.weekDays, payload.workouts);
  return fromWeek ?? Math.min(7, Math.max(0, Number(payload.setup?.trainingDaysPerWeek ?? 5)));
}

export const DEFAULT_G_PER_KG = { protein: 2, fat: 1, carbs: 4 } as const;
export type GramsPerKg = { protein: number; fat: number; carbs: number };

export interface EnergyInput {
  weightKg: number | null;
  heightCm: number | null;
  ageYears: number | null;
  sex: "M" | "F" | null;
}

/** TMB (Mifflin-St Jeor). null se faltar peso, altura, idade ou sexo. */
export function mifflinBmr({ weightKg, heightCm, ageYears, sex }: EnergyInput): number | null {
  if (!weightKg || !heightCm || !ageYears || !sex) return null;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return Math.round(base + (sex === "M" ? 5 : -161));
}

/** Fator de atividade pelos dias de treino por semana. */
export function activityFactor(trainingDays: number): number {
  if (trainingDays <= 1) return 1.2;
  if (trainingDays <= 3) return 1.375;
  if (trainingDays <= 5) return 1.55;
  return 1.725;
}

export function activityLabel(trainingDays: number): string {
  if (trainingDays <= 1) return "sedentário";
  if (trainingDays <= 3) return "leve";
  if (trainingDays <= 5) return "moderado";
  return "alto";
}

/** Macros e kcal pela regra de g/kg. */
export function macrosFromWeight(weightKg: number, perKg: GramsPerKg = DEFAULT_G_PER_KG) {
  const protein = Math.round(weightKg * perKg.protein);
  const fat = Math.round(weightKg * perKg.fat);
  const carbs = Math.round(weightKg * perKg.carbs);
  return { protein, fat, carbs, calories: Math.round(protein * 4 + carbs * 4 + fat * 9) };
}

export interface EnergyBase {
  bmr: number | null;
  tdee: number | null;
  factor: number;
  suggestion: ReturnType<typeof macrosFromWeight> | null;
  /** O que falta na anamnese para calcular o basal. */
  missing: string[];
}

export function computeEnergyBase(input: EnergyInput, trainingDays: number, perKg: GramsPerKg = DEFAULT_G_PER_KG): EnergyBase {
  const bmr = mifflinBmr(input);
  const factor = activityFactor(trainingDays);
  const missing: string[] = [];
  if (!input.weightKg) missing.push("peso");
  if (!input.heightCm) missing.push("altura");
  if (!input.ageYears) missing.push("idade");
  if (!input.sex) missing.push("sexo");
  return {
    bmr,
    tdee: bmr != null ? Math.round(bmr * factor) : null,
    factor,
    suggestion: input.weightKg ? macrosFromWeight(input.weightKg, perKg) : null,
    missing,
  };
}
