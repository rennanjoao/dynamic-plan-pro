import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/lib/exerciseLibrary", () => ({
  listAllLibraryExercises: async () => [
    { key: "agachamento_livre", displayName: "Agachamento livre", url: "u", primaryMuscleGroup: "quadriceps" },
    { key: "cadeira_extensora", displayName: "Cadeira extensora", url: "u", primaryMuscleGroup: "quadriceps" },
    { key: "elevacao_pelvica", displayName: "Elevação pélvica", url: "u", primaryMuscleGroup: "gluteo" },
    { key: "supino_reto", displayName: "Supino reto", url: "u", primaryMuscleGroup: "peito" },
    { key: "sem_grupo", displayName: "Exercício X", url: "u", primaryMuscleGroup: null },
  ],
}));

import { CoachExerciseLibraryDialog } from "../CoachExerciseLibraryDialog";

describe("Biblioteca de exercícios — filtro por musculatura", () => {
  it("mostra só os grupos que têm exercício e filtra a lista", async () => {
    render(<CoachExerciseLibraryDialog open onOpenChange={() => {}} onConfirm={() => {}} />);
    const bar = await screen.findByTestId("library-muscle-filter");
    expect(within(bar).getAllByRole("radio").map((b) => b.textContent)).toEqual(["Todos", "Peito1", "Quadríceps2", "Glúteo1"]);
    expect(screen.getByText("Exercício X")).toBeTruthy();
    await userEvent.click(screen.getByTestId("muscle-chip-quadriceps"));
    expect(screen.getByText("Agachamento livre")).toBeTruthy();
    expect(screen.getByText("Cadeira extensora")).toBeTruthy();
    expect(screen.queryByText("Supino reto")).toBeNull();
    expect(screen.queryByText("Exercício X")).toBeNull();
    // busca combina com o filtro
    await userEvent.type(screen.getByPlaceholderText("Buscar exercício…"), "cadeira");
    expect(screen.queryByText("Agachamento livre")).toBeNull();
    expect(screen.getByText("Cadeira extensora")).toBeTruthy();
    await userEvent.click(screen.getByTestId("muscle-chip-all"));
    expect(screen.getByText("Cadeira extensora")).toBeTruthy();
  });
});
