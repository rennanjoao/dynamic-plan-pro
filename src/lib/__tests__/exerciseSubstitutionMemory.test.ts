import { describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: api }));
import { rankPersonalAlternatives, loadSubstitutionPreferences, confirmSubstitutionPreference } from "../exerciseSubstitutionMemory";
import type { LibraryEntry } from "../exerciseLibrary";

const entry = (key: string): LibraryEntry => ({ key, displayName: key, url: "/exercise.gif", aliases: [], primaryMuscleGroup: "peito", secondaryMuscleGroups: [] });
const now = Date.parse("2026-11-29T12:00:00Z");
const pref = (key: string, count = 1, date = "2026-11-29T12:00:00Z") => ({ substitute_exercise_key: key, confirmation_count: count, last_confirmed_at: date });

describe("personal alternative learning", () => {
  it("scopes preference reads to the professional and the canonical source exercise", async () => {
    const query = { select: vi.fn(), eq: vi.fn() };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValueOnce(query).mockResolvedValueOnce({ data: [pref("maquina")], error: null });
    api.from.mockReturnValue(query);
    expect(await loadSubstitutionPreferences("professional-a", "supino")).toEqual([pref("maquina")]);
    expect(api.from).toHaveBeenCalledWith("coach_exercise_substitutions");
    expect(query.eq.mock.calls).toEqual([["coach_id", "professional-a"], ["source_exercise_key", "supino"]]);
  });
  it("confirms only the exercise pair and lets the server identify the professional", async () => {
    api.rpc.mockResolvedValueOnce({ error: null });
    await confirmSubstitutionPreference("supino", "maquina");
    expect(api.rpc).toHaveBeenCalledWith("confirm_exercise_substitution", { p_source_key: "supino", p_substitute_key: "maquina" });
  });
  it("does not silently report successful learning when persistence fails", async () => {
    api.rpc.mockResolvedValueOnce({ error: new Error("Denied") });
    await expect(confirmSubstitutionPreference("supino", "maquina")).rejects.toThrow("Denied");
  });
  it("prioritizes an explicitly chosen alternative over the library fallback", () => {
    expect(rankPersonalAlternatives("supino", [entry("halteres")], [entry("halteres"), entry("maquina")], [pref("maquina")], now).map(e => e.key)).toEqual(["maquina", "halteres"]);
  });
  it("weights frequency among equally recent confirmations", () => {
    expect(rankPersonalAlternatives("supino", [], [entry("halteres"), entry("maquina")], [pref("halteres"), pref("maquina", 5)], now)[0]?.key).toBe("maquina");
  });
  it("allows a new choice to outweigh an old repeated habit", () => {
    expect(rankPersonalAlternatives("supino", [], [entry("halteres"), entry("maquina")], [pref("halteres", 20, "2026-01-01T00:00:00Z"), pref("maquina")], now)[0]?.key).toBe("maquina");
  });
  it("does not learn unconfirmed, missing, duplicate or self alternatives", () => {
    expect(rankPersonalAlternatives("supino", [entry("halteres")], [entry("supino"), entry("halteres")], [pref("supino"), pref("missing"), pref("halteres", 0)], now)).toEqual([entry("halteres")]);
  });
  it("marks learned choices and preserves the fallback when personal history is empty", () => {
    expect(rankPersonalAlternatives("supino", [entry("halteres")], [entry("halteres")], [], now)).toEqual([entry("halteres")]);
    expect(rankPersonalAlternatives("supino", [entry("halteres")], [entry("halteres")], [pref("halteres")], now)).toEqual([{ ...entry("halteres"), learned: true }]);
  });
});