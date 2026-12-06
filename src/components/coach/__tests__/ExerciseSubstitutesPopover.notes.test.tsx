import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/exerciseLibrary", () => ({
  searchExerciseLibrary: async () => [],
  getLibraryEntry: async (_n: unknown, key: string) => ({ key, displayName: key === "leg_press" ? "Leg press" : "Hack", url: `https://gif/${key}.gif`, aliases: [], primaryMuscleGroup: "quadriceps", secondaryMuscleGroups: [] }),
}));
vi.mock("@/lib/exerciseSubstitutionSuggestions", () => ({ getExerciseAlternatives: async () => [], getSubstitutionSourceKey: async () => "agach" }));
vi.mock("@/lib/exerciseSubstitutionMemory", () => ({ confirmSubstitutionPreference: async () => {} }));

import { ExerciseSubstitutesPopover } from "../ExerciseSubstitutesPopover";

describe("Alternativas: obs e GIF", () => {
  it("cada alternativa tem GIF que abre grande e obs própria; tirar a alternativa tira a obs", async () => {
    const calls: Array<{ keys: string[]; notes?: Record<string, string> }> = [];
    function H() {
      const [keys, setKeys] = useState(["leg_press", "hack"]);
      const [notes, setNotes] = useState<Record<string, string>>({ hack: "Pés altos" });
      return (
        <ExerciseSubstitutesPopover
          exerciseName="Agachamento" value={keys} notes={notes} open onOpenChange={() => {}}
          onChange={(k, n) => { calls.push({ keys: k, notes: n }); setKeys(k); if (n) setNotes(n); }}
          onNotesChange={setNotes}
        />
      );
    }
    render(<H />);
    const list = await screen.findByTestId("substitutes-selected");
    expect(await within(list).findByText("Leg press")).toBeTruthy();
    const inputs = within(list).getAllByTestId("substitute-note");
    expect(inputs[1]).toHaveValue("Pés altos");
    await userEvent.type(inputs[0], "Banco a 45°");
    expect(within(list).getAllByTestId("substitute-note")[0]).toHaveValue("Banco a 45°");
    await userEvent.click(within(list).getByRole("button", { name: "Ver GIF de Leg press" }));
    expect(await screen.findByAltText(/Leg press/)).toHaveAttribute("src", "https://gif/leg_press.gif");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(screen.getByTestId("substitutes-selected")).getByRole("button", { name: "Remover Hack" }));
    expect(calls.at(-1)).toEqual({ keys: ["leg_press"], notes: { leg_press: "Banco a 45°" } });
  });
});
