import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/exerciseLibrary", () => ({ getLibraryEntry: vi.fn(), loadLibrary: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { rankExerciseAlternatives } from "../exerciseSubstitutionSuggestions";
import { QUICK_SET_PRESETS } from "../prescriptionMemory";
import type { LibraryEntry } from "../exerciseLibrary";

const entry = (key: string, displayName: string, group: LibraryEntry["primaryMuscleGroup"]): LibraryEntry => ({
  key, displayName, primaryMuscleGroup: group, secondaryMuscleGroups: [], aliases: [], url: "/exercise.gif",
});

describe("exercise alternative trial", () => {
  it("removes the 5 sets of 5 quick preset and preserves the other prescriptions", () => {
    expect(QUICK_SET_PRESETS.some((p) => p.sets === "5" && p.reps === "5")).toBe(false);
    expect(QUICK_SET_PRESETS.map(({ sets, reps }) => [sets, reps])).toEqual([
      ["4", "8-12"], ["3", "10-15"], ["3", "12"], ["4", "15-20"],
    ]);
  });
  it("suggests a different exercise from the same primary group, prioritizing the named movement", () => {
    const source = entry("supino_reto", "Supino reto", "peito");
    const result = rankExerciseAlternatives(source.displayName, source, [
      source, entry("crucifixo", "Crucifixo", "peito"),
      entry("supino_halteres", "Supino halteres", "peito"), entry("remada", "Remada", "costas"),
    ]);
    expect(result.map((e) => e.key)).toEqual(["supino_halteres", "crucifixo"]);
  });
  it("supports a manually typed exercise without a GIF", () => {
    expect(rankExerciseAlternatives("Supino reto livre", null, [entry("supino_halteres", "Supino halteres", "peito")]).map((e) => e.key)).toEqual(["supino_halteres"]);
  });
  it("does not invent a group for an unknown exercise", () => {
    expect(rankExerciseAlternatives("Movimento personalizado", null, [entry("supino", "Supino", "peito")])).toEqual([]);
  });
});