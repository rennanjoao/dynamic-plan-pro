import { describe, expect, it } from "vitest";
import {
  EXERCISE_FLAGS,
  EXERCISE_FLAG_INFO,
  flagAppliesToSet,
  flagInfoOf,
  normalizeExerciseFlag,
} from "../exerciseFlags";
import { ExerciseSchema, ProtocolPayloadSchema } from "../protocolSchema";
import { detectProtocolChanges } from "../protocolChangeDetector";

describe("sinalização de esforço — regras", () => {
  it("só aceita as sinalizações prontas; o resto vira 'sem sinalização'", () => {
    for (const f of EXERCISE_FLAGS) expect(normalizeExerciseFlag(f)).toBe(f);
    expect(normalizeExerciseFlag("drop_set")).toBeUndefined();
    expect(normalizeExerciseFlag("")).toBeUndefined();
    expect(normalizeExerciseFlag(null)).toBeUndefined();
    expect(normalizeExerciseFlag(1)).toBeUndefined();
  });

  it("todo texto é preenchido e fala de técnica nas sinalizações de falha (segurança)", () => {
    for (const f of EXERCISE_FLAGS) {
      const i = EXERCISE_FLAG_INFO[f];
      expect(i.label.length).toBeGreaterThan(5);
      expect(i.help.length).toBeGreaterThan(20);
      expect(i.reminder.length).toBeGreaterThan(20);
    }
    expect(EXERCISE_FLAG_INFO.failure_last.reminder).toMatch(/técnica/i);
    expect(EXERCISE_FLAG_INFO.failure_all.reminder).toMatch(/técnica/i);
  });

  it("flagInfoOf: devolve os textos da sinalização, ou null sem ela", () => {
    expect(flagInfoOf({ flag: "failure_last" })?.label).toBe("Última série até a falha");
    expect(flagInfoOf({ flag: "nada" })).toBeNull();
    expect(flagInfoOf({})).toBeNull();
    expect(flagInfoOf(undefined)).toBeNull();
  });

  it("última série até a falha: o lembrete vale só na última série", () => {
    expect([0, 1, 2].map((i) => flagAppliesToSet("failure_last", i, 3))).toEqual([false, false, true]);
    // uma série só: ela é a última
    expect(flagAppliesToSet("failure_last", 0, 1)).toBe(true);
    // número de séries desconhecido (0): trata como 1
    expect(flagAppliesToSet("failure_last", 0, 0)).toBe(true);
  });

  it("todas até a falha e 'pare antes' valem em toda série; sem sinalização, nunca", () => {
    expect([0, 1, 2].map((i) => flagAppliesToSet("failure_all", i, 3))).toEqual([true, true, true]);
    expect([0, 1, 2].map((i) => flagAppliesToSet("stop_before_failure", i, 3))).toEqual([true, true, true]);
    expect(flagAppliesToSet(undefined, 2, 3)).toBe(false);
  });
});

describe("sinalização de esforço — dentro do protocolo", () => {
  it("o exercício guarda a sinalização no schema (não é descartada)", () => {
    expect(ExerciseSchema.parse({ name: "Leg Press", flag: "failure_last" }).flag).toBe("failure_last");
  });

  it("exercícios antigos (sem o campo) continuam iguais", () => {
    const ex = ExerciseSchema.parse({ name: "Supino" });
    expect(ex.flag).toBeUndefined();
  });

  it("valor desconhecido não derruba o exercício: só some a sinalização", () => {
    const ex = ExerciseSchema.parse({ name: "Supino", sets: "3", flag: "valor_do_futuro" });
    expect(ex.name).toBe("Supino");
    expect(ex.sets).toBe("3");
    expect(ex.flag).toBeUndefined();
  });

  it("sobrevive ao protocolo inteiro (salvar → ler)", () => {
    const payload = ProtocolPayloadSchema.parse({
      setup: { split: "A", mealsCount: 4, carbCycle: false },
      workouts: [{ key: "A", focus: "Pernas", exercises: [{ name: "Leg Press", sets: "3", flag: "failure_last" }, { name: "Cadeira extensora" }] }],
      weekDays: { seg: "A" },
    });
    const again = ProtocolPayloadSchema.parse(JSON.parse(JSON.stringify(payload)));
    expect(again.workouts[0].exercises[0].flag).toBe("failure_last");
    expect(again.workouts[0].exercises[1].flag).toBeUndefined();
  });
});

describe("sinalização de esforço — aviso de mudança para o aluno", () => {
  type Payload = { workouts: Array<{ key: string; focus: string; exercises: Array<Record<string, unknown>> }> };
  const base = (): Payload => ({
    workouts: [{ key: "seg", focus: "Pernas", exercises: [{ name: "Leg Press", sets: "3", reps: "10", rest: "60s", cadence: "", notes: "" }] }],
  });
  const clone = (p: Payload): Payload => JSON.parse(JSON.stringify(p));

  it("marcar uma sinalização gera 'Nova sinalização em …' com a explicação", () => {
    const prev = base();
    const next = clone(prev);
    next.workouts[0].exercises[0].flag = "failure_last";
    const res = detectProtocolChanges(prev, next);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      category: "treino",
      importance: "media",
      label: "Nova sinalização em Leg Press: Última série até a falha",
      detail: EXERCISE_FLAG_INFO.failure_last.help,
    });
  });

  it("tirar a sinalização também avisa", () => {
    const next = base();
    const prev = clone(next);
    prev.workouts[0].exercises[0].flag = "failure_all";
    const res = detectProtocolChanges(prev, next);
    expect(res).toHaveLength(1);
    expect(res[0].label).toBe("Sinalização removida de Leg Press");
  });

  it("sem mudança de sinalização, nada novo (valor inválido conta como sem sinalização)", () => {
    const prev = base();
    const next = clone(prev);
    next.workouts[0].exercises[0].flag = "invalida";
    expect(detectProtocolChanges(prev, next)).toEqual([]);
  });
});
