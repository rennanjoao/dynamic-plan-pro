import { describe, expect, it } from "vitest";
import {
  cardioMinutes, classifyExercise, estimateExercise, estimateWorkout, estimateWorkoutByWeek, parseRange, secondsPerRep,
} from "@/lib/workoutDuration";

describe("classifica o exercício pela montagem", () => {
  it("barra livre pesada demora mais", () => {
    expect(classifyExercise({ name: "Levantamento Terra" })).toBe("heavy");
    expect(classifyExercise({ name: "Agachamento livre" })).toBe("heavy");
    expect(classifyExercise({ name: "Supino reto com barra" })).toBe("heavy");
    expect(classifyExercise({ name: "Hip thrust" })).toBe("heavy");
  });
  it("halter/máquina não é pesado; isolador é rápido; mobilidade à parte", () => {
    expect(classifyExercise({ name: "Supino reto com halteres" })).toBe("compound");
    expect(classifyExercise({ name: "Leg press 45" })).toBe("compound");
    expect(classifyExercise({ name: "Cadeira extensora" })).toBe("isolation");
    expect(classifyExercise({ name: "Alongamento de posterior", is_mobility: true })).toBe("mobility");
  });
});

describe("lê a prescrição", () => {
  it("séries e reps em faixa", () => {
    expect(parseRange("3 a 4 séries", 3)).toEqual([3, 4]);
    expect(parseRange("4x", 3)).toEqual([4, 4]);
    expect(parseRange("", 3)).toEqual([3, 3]);
  });
  it("cadência", () => {
    expect(secondsPerRep("3010")).toBe(4);
    expect(secondsPerRep("2s conc / 3s exc")).toBe(5);
    expect(secondsPerRep("1s conc / 1-2s exc")).toBe(2.5);
    expect(secondsPerRep("")).toBe(3);
  });
  it("aeróbico", () => {
    expect(cardioMinutes("20 min")).toBe(20);
    expect(cardioMinutes("30 a 40 min")).toBe(35);
    expect(cardioMinutes("1h")).toBe(60);
  });
});

describe("tempo do treino", () => {
  it("terra demora mais que extensora com a mesma prescrição", () => {
    const rx = { sets: "4", reps: "8", rest: "90s" };
    const terra = estimateExercise({ name: "Levantamento terra", ...rx });
    const ext = estimateExercise({ name: "Cadeira extensora", ...rx });
    expect(terra.minSeconds - ext.minSeconds).toBe(180);
  });

  it("treino típico de 6 exercícios fica perto de 50 min", () => {
    const w = estimateWorkout([
      { name: "Levantamento terra", sets: "4", reps: "6 a 8", rest: "2 min" },
      { name: "Leg press", sets: "4", reps: "10 a 12", rest: "90s" },
      { name: "Afundo com halteres", sets: "3", reps: "10", rest: "90s" },
      { name: "Cadeira flexora", sets: "3", reps: "12", rest: "60s" },
      { name: "Cadeira abdutora", sets: "3", reps: "15", rest: "45s" },
      { name: "Panturrilha em pé", sets: "4", reps: "15", rest: "45s" },
    ]);
    expect(w.exercises).toBe(6);
    expect(w.avgMinutes).toBeGreaterThanOrEqual(45);
    expect(w.avgMinutes).toBeLessThanOrEqual(60);
    expect(w.minMinutes).toBeLessThanOrEqual(w.maxMinutes);
  });

  it("drop set soma tempo; bi-set divide o descanso; linha vazia não conta", () => {
    const base = estimateExercise({ name: "Rosca direta", sets: "3", reps: "10", rest: "60s" });
    expect(estimateExercise({ name: "Rosca direta", sets: "3", reps: "10", rest: "60s", notes: "drop set na última" }).minSeconds).toBeGreaterThan(base.minSeconds);
    expect(estimateExercise({ name: "Rosca direta", sets: "3", reps: "10", rest: "60s", notes: "bi-set com tríceps" }).minSeconds).toBeLessThan(base.minSeconds);
    expect(estimateWorkout([{ name: "" }]).exercises).toBe(0);
  });

  it("com periodização, cada semana tem seu tempo", () => {
    const per = {
      enabled: true,
      weeks: [
        { sets: "5", reps: "5", rest: "3 min", cadence: "" },
        { sets: "4", reps: "10", rest: "90s", cadence: "" },
        { sets: "4", reps: "10", rest: "90s", cadence: "" },
        { sets: "3", reps: "15", rest: "30s", cadence: "" },
      ],
      overrides: {},
    };
    const weeks = estimateWorkoutByWeek({ key: "A", exercises: [{ name: "Agachamento livre", __id: "x" }, { name: "Cadeira extensora", __id: "y" }] }, per as never);
    expect(weeks).toHaveLength(4);
    expect(weeks[0].avgMinutes).toBeGreaterThan(weeks[3].avgMinutes);
  });
});
