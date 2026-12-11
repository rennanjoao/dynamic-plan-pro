import { describe, expect, it } from "vitest";
import { parseRxInput, RX_PRESETS } from "@/lib/rxPresets";
import { parseRestTime } from "@/lib/timeParser";
import { estimateExercise } from "@/lib/workoutDuration";

describe("leitura do que o coach digita", () => {
  it("4x10-12 vira séries + reps (em qualquer dos dois campos)", () => {
    expect(parseRxInput("sets", "4x10-12")).toEqual({ sets: "4", reps: "10-12" });
    expect(parseRxInput("reps", "3 X 8")).toEqual({ sets: "3", reps: "8" });
    expect(parseRxInput("sets", "4 × 15 a 17")).toEqual({ sets: "4", reps: "15-17" });
    expect(parseRxInput("sets", "4")).toBeNull();
  });
  it("reps '10 a 12' vira '10-12'", () => {
    expect(parseRxInput("reps", "10 a 12")).toEqual({ reps: "10-12" });
    expect(parseRxInput("reps", "10-12")).toBeNull();
  });
  it("descanso só com número ganha unidade e o cronômetro entende", () => {
    expect(parseRxInput("rest", "60")).toEqual({ rest: "60s" });
    expect(parseRxInput("rest", "2")).toEqual({ rest: "2 min" });
    expect(parseRxInput("rest", "1,5")).toEqual({ rest: "1,5 min" });
    expect(parseRxInput("rest", "60s")).toBeNull();
    expect(parseRestTime("60s")).toEqual([60]);
    expect(parseRestTime("2 min")).toEqual([120]);
  });
  it("cadência '2-1-2-0' vira '2120'; o tempo do treino lê", () => {
    expect(parseRxInput("cadence", "2-1-2-0")).toEqual({ cadence: "2120" });
    expect(parseRxInput("cadence", "2120")).toBeNull();
    const a = estimateExercise({ name: "Cadeira extensora", sets: "4", reps: "10-12", cadence: "2120", rest: "60s" });
    const b = estimateExercise({ name: "Cadeira extensora", sets: "4", reps: "10-12", cadence: "3131", rest: "60s" });
    expect(b.minSeconds).toBeGreaterThan(a.minSeconds);
  });
  it("atalhos pedidos", () => {
    expect(RX_PRESETS.sets.map((p) => p.label)).toEqual(["4×8", "4×10-12", "4×15-17", "3×8", "3×10-12"]);
    // as três padrão da periodização na frente (Força, Moderada/Técnica, Metabólica) e os atalhos de sempre
    expect(RX_PRESETS.cadence.map((p) => p.label)).toEqual(["2010", "3110", "1010", "2120", "2121", "3131"]);
    expect(RX_PRESETS.rest.map((p) => p.label)).toEqual(["60s", "50s", "35s"]);
  });
});
