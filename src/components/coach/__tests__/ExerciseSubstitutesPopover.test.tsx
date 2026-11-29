import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/exerciseLibrary", () => ({ searchExerciseLibrary: vi.fn(async () => []) }));
vi.mock("@/lib/exerciseSubstitutionSuggestions", () => ({
  getExerciseAlternatives: vi.fn(async () => [
    { key: "supino_halteres", displayName: "Supino halteres", url: "/exercise.gif", primaryMuscleGroup: "peito" },
    { key: "supino_maquina", displayName: "Supino máquina", url: "/exercise.gif", primaryMuscleGroup: "peito" },
  ]),
}));
import { ExerciseSubstitutesPopover } from "../ExerciseSubstitutesPopover";

describe("trial alternative confirmation", () => {
  it("opening and cycling suggestions do not save; explicit approval adds only an allowed alternative", async () => {
    const onChange = vi.fn();
    render(<ExerciseSubstitutesPopover exerciseName="Supino reto" value={[]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Alternativas para Supino reto" }));
    await screen.findByRole("button", { name: "Adicionar alternativa" });
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Outra sugestão" }));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar alternativa" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(["supino_maquina"]));
  });
});