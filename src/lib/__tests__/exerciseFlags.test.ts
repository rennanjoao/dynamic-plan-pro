import { describe, expect, it } from "vitest";
import {
  EXERCISE_FLAGS,
  EXERCISE_FLAG_INFO,
  effectiveFlagScope,
  flagAppliesToSet,
  flagInfoOf,
  normalizeExerciseFlag,
} from "../exerciseFlags";
import { ExerciseSchema, ProtocolPayloadSchema } from "../protocolSchema";
import { detectProtocolChanges } from "../protocolChangeDetector";

describe("sinalização RIR — regras", () => {
  it("só aceita RIR 2, RIR 1 e RIR 0; o resto vira 'sem sinalização'", () => {
    expect([...EXERCISE_FLAGS]).toEqual(["rir2", "rir1", "rir0"]);
    for (const f of EXERCISE_FLAGS) expect(normalizeExerciseFlag(f)).toBe(f);
    // as sinalizações antigas (nunca publicadas) não existem mais
    expect(normalizeExerciseFlag("failure_last")).toBeUndefined();
    expect(normalizeExerciseFlag("drop_set")).toBeUndefined();
    expect(normalizeExerciseFlag("")).toBeUndefined();
    expect(normalizeExerciseFlag(null)).toBeUndefined();
    expect(normalizeExerciseFlag(1)).toBeUndefined();
  });

  it("cores e textos de cada nível seguem o combinado: RIR 2 verde, RIR 1 laranja, RIR 0 vermelho", () => {
    expect(EXERCISE_FLAG_INFO.rir2).toMatchObject({ badge: "RIR 2", name: "Confortável-pesado", tone: "green" });
    expect(EXERCISE_FLAG_INFO.rir1).toMatchObject({ badge: "RIR 1", name: "Quase no limite", tone: "orange" });
    expect(EXERCISE_FLAG_INFO.rir0).toMatchObject({ badge: "RIR 0", name: "Falha muscular", tone: "red" });
    expect(EXERCISE_FLAG_INFO.rir2.detail).toBe(
      "Você termina a série sentindo que ainda conseguiria fazer 2 repetições bem feitas. Ótimo para focar na postura e na técnica.",
    );
    expect(EXERCISE_FLAG_INFO.rir1.detail).toBe(
      "Você termina a série sabendo que só sairia mais 1 repetição limpa. O peso já sobe bem devagar, mas sem roubar o movimento.",
    );
    expect(EXERCISE_FLAG_INFO.rir0.detail).toBe("Você vai até o limite máximo, onde o peso não sobe mais com boa técnica.");
    for (const f of EXERCISE_FLAGS) {
      const i = EXERCISE_FLAG_INFO[f];
      expect(i.label).toBe(`${i.badge} · ${i.name}`);
      expect(i.summary.length).toBeGreaterThan(10);
      expect(i.reminder.length).toBeGreaterThan(20);
    }
    // a falha sempre lembra de manter a técnica (segurança)
    expect(EXERCISE_FLAG_INFO.rir0.reminder).toMatch(/técnica/i);
  });

  it("padrão de séries: RIR 0 só na última; RIR 1 e RIR 2 em todas; a escolha do coach manda", () => {
    expect(effectiveFlagScope("rir0")).toBe("last");
    expect(effectiveFlagScope("rir1")).toBe("all");
    expect(effectiveFlagScope("rir2")).toBe("all");
    expect(effectiveFlagScope("rir0", "all")).toBe("all");
    expect(effectiveFlagScope("rir2", "last")).toBe("last");
    // valor estranho de séries cai no padrão do nível
    expect(effectiveFlagScope("rir0", "metade")).toBe("last");
  });

  it("flagInfoOf: devolve nível, séries e textos, ou null sem sinalização", () => {
    const info = flagInfoOf({ flag: "rir0" });
    expect(info).toMatchObject({ flag: "rir0", scope: "last", label: "RIR 0 · Falha muscular", tone: "red" });
    expect(info?.summaryLine).toBe("RIR 0 · Falha muscular · última série");
    expect(flagInfoOf({ flag: "rir2", flagScope: "last" })?.summaryLine).toBe("RIR 2 · Confortável-pesado · última série");
    expect(flagInfoOf({ flag: "rir1" })?.summaryLine).toBe("RIR 1 · Quase no limite · todas as séries");
    expect(flagInfoOf({ flag: "nada" })).toBeNull();
    // séries sem nível não mostram nada
    expect(flagInfoOf({ flagScope: "all" })).toBeNull();
    expect(flagInfoOf(undefined)).toBeNull();
  });

  it("RIR 0 sem escolha: o lembrete vale só na última série", () => {
    const ex = { flag: "rir0" };
    expect([0, 1, 2].map((i) => flagAppliesToSet(ex, i, 3))).toEqual([false, false, true]);
    // uma série só: ela é a última
    expect(flagAppliesToSet(ex, 0, 1)).toBe(true);
    // número de séries desconhecido (0): trata como 1
    expect(flagAppliesToSet(ex, 0, 0)).toBe(true);
  });

  it("RIR 1 e RIR 2 valem em toda série; 'última série' escolhida vale só na última; sem sinalização, nunca", () => {
    expect([0, 1, 2].map((i) => flagAppliesToSet({ flag: "rir1" }, i, 3))).toEqual([true, true, true]);
    expect([0, 1, 2].map((i) => flagAppliesToSet({ flag: "rir2" }, i, 3))).toEqual([true, true, true]);
    expect([0, 1, 2].map((i) => flagAppliesToSet({ flag: "rir2", flagScope: "last" }, i, 3))).toEqual([false, false, true]);
    expect([0, 1, 2].map((i) => flagAppliesToSet({ flag: "rir0", flagScope: "all" }, i, 3))).toEqual([true, true, true]);
    expect(flagAppliesToSet({}, 2, 3)).toBe(false);
    expect(flagAppliesToSet(undefined, 2, 3)).toBe(false);
  });
});

describe("sinalização RIR — dentro do protocolo", () => {
  it("o exercício guarda nível e séries no schema (não são descartados)", () => {
    const ex = ExerciseSchema.parse({ name: "Leg Press", flag: "rir0", flagScope: "last" });
    expect(ex.flag).toBe("rir0");
    expect(ex.flagScope).toBe("last");
  });

  it("exercícios antigos (sem os campos) continuam iguais", () => {
    const ex = ExerciseSchema.parse({ name: "Supino" });
    expect(ex.flag).toBeUndefined();
    expect(ex.flagScope).toBeUndefined();
  });

  it("valor desconhecido não derruba o exercício: só some a sinalização", () => {
    const ex = ExerciseSchema.parse({ name: "Supino", sets: "3", flag: "valor_do_futuro", flagScope: "metade" });
    expect(ex.name).toBe("Supino");
    expect(ex.sets).toBe("3");
    expect(ex.flag).toBeUndefined();
    expect(ex.flagScope).toBeUndefined();
  });

  it("sobrevive ao protocolo inteiro (salvar → ler)", () => {
    const payload = ProtocolPayloadSchema.parse({
      setup: { split: "A", mealsCount: 4, carbCycle: false },
      workouts: [
        {
          key: "A",
          focus: "Pernas",
          exercises: [{ name: "Leg Press", sets: "3", flag: "rir0", flagScope: "last" }, { name: "Cadeira extensora" }],
        },
      ],
      weekDays: { seg: "A" },
    });
    const again = ProtocolPayloadSchema.parse(JSON.parse(JSON.stringify(payload)));
    expect(again.workouts[0].exercises[0].flag).toBe("rir0");
    expect(again.workouts[0].exercises[0].flagScope).toBe("last");
    expect(again.workouts[0].exercises[1].flag).toBeUndefined();
  });
});

describe("sinalização RIR — aviso de mudança para o aluno", () => {
  type Payload = { workouts: Array<{ key: string; focus: string; exercises: Array<Record<string, unknown>> }> };
  const base = (): Payload => ({
    workouts: [{ key: "seg", focus: "Pernas", exercises: [{ name: "Leg Press", sets: "3", reps: "10", rest: "60s", cadence: "", notes: "" }] }],
  });
  const clone = (p: Payload): Payload => JSON.parse(JSON.stringify(p));

  it("marcar um nível gera 'Nova sinalização em …' com as séries e a explicação", () => {
    const prev = base();
    const next = clone(prev);
    next.workouts[0].exercises[0].flag = "rir0";
    const res = detectProtocolChanges(prev, next);
    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      category: "treino",
      importance: "media",
      label: "Nova sinalização em Leg Press: RIR 0 · Falha muscular · última série",
      detail: EXERCISE_FLAG_INFO.rir0.detail,
    });
  });

  it("mudar em quais séries vale também avisa", () => {
    const prev = base();
    prev.workouts[0].exercises[0].flag = "rir0";
    const next = clone(prev);
    next.workouts[0].exercises[0].flagScope = "all";
    const res = detectProtocolChanges(prev, next);
    expect(res).toHaveLength(1);
    expect(res[0].label).toBe("Nova sinalização em Leg Press: RIR 0 · Falha muscular · todas as séries");
  });

  it("escolher o mesmo padrão de forma explícita não avisa nada (continua igual)", () => {
    const prev = base();
    prev.workouts[0].exercises[0].flag = "rir0";
    const next = clone(prev);
    next.workouts[0].exercises[0].flagScope = "last"; // já era o padrão do RIR 0
    expect(detectProtocolChanges(prev, next)).toEqual([]);
  });

  it("tirar a sinalização também avisa", () => {
    const next = base();
    const prev = clone(next);
    prev.workouts[0].exercises[0].flag = "rir1";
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
