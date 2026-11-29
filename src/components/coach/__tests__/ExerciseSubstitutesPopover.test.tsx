import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/exerciseLibrary", () => ({
  searchExerciseLibrary: vi.fn(async () => [{ key: "remada", displayName: "Remada", url: "/exercise.gif" }]),
  getLibraryEntry: vi.fn(async () => ({ key: "remada", displayName: "Remada", url: "/exercise.gif", primaryMuscleGroup: "costas" })),
}));
vi.mock("@/lib/exerciseSubstitutionMemory", () => ({ confirmSubstitutionPreference: vi.fn(async () => undefined) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/exerciseSubstitutionSuggestions", () => ({
  getSubstitutionSourceKey: vi.fn(async () => "supino_reto"),
  getExerciseAlternatives: vi.fn(async () => [
    { key: "supino_halteres", displayName: "Supino halteres", url: "/exercise.gif", primaryMuscleGroup: "peito" },
    { key: "supino_maquina", displayName: "Supino máquina", url: "/exercise.gif", primaryMuscleGroup: "peito" },
  ]),
}));
import { ExerciseSubstitutesPopover } from "../ExerciseSubstitutesPopover";
import { confirmSubstitutionPreference } from "@/lib/exerciseSubstitutionMemory";

describe("trial alternative confirmation", () => {
  beforeEach(() => vi.clearAllMocks());
  it("opening and cycling suggestions do not save; explicit approval adds only an allowed alternative", async () => {
    const onChange = vi.fn();
    render(<ExerciseSubstitutesPopover coachId="professional" exerciseName="Supino reto" value={[]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Alternativas para Supino reto" }));
    await screen.findByRole("button", { name: "Adicionar alternativa" });
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Outra sugestão" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(confirmSubstitutionPreference).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar alternativa" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(["supino_maquina"]));
    await waitFor(() => expect(confirmSubstitutionPreference).toHaveBeenCalledWith("supino_reto", "supino_maquina"));
  });
  it("lets the professional replace the suggestion before explicit confirmation", async () => {
    const onChange = vi.fn();
    render(<ExerciseSubstitutesPopover coachId="professional" exerciseName="Supino reto" value={[]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Alternativas para Supino reto" }));
    await userEvent.click(await screen.findByRole("button", { name: "Trocar sugestão" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar alternativa" }), "Remada");
    await userEvent.click(await screen.findByRole("button", { name: "Selecionar Remada" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(confirmSubstitutionPreference).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar alternativa" }));
    await waitFor(() => expect(confirmSubstitutionPreference).toHaveBeenCalledWith("supino_reto", "remada"));
    expect(onChange).toHaveBeenCalledWith(["remada"]);
  });
  it("removing an allowed alternative does not record a positive preference", async () => {
    const onChange = vi.fn();
    render(<ExerciseSubstitutesPopover coachId="professional" exerciseName="Supino reto" value={["supino_halteres"]} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Alternativas para Supino reto" }));
    await userEvent.click(await screen.findByRole("button", { name: "Remover supino halteres" }));
    expect(onChange).toHaveBeenCalledWith([]);
    expect(confirmSubstitutionPreference).not.toHaveBeenCalled();
  });
});