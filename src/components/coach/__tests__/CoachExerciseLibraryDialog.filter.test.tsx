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

describe("Biblioteca de exercícios — grade com GIF grande", () => {
  it("abre em grade, a lupa mostra grande e marca dali; a bandeja tira; adiciona os marcados", async () => {
    localStorage.clear();
    const onConfirm = vi.fn();
    render(<CoachExerciseLibraryDialog open onOpenChange={() => {}} onConfirm={onConfirm} />);
    const cards = await screen.findAllByTestId("library-card");
    expect(cards).toHaveLength(5);
    await userEvent.click(cards[0]); // Agachamento livre
    expect(cards[0]).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Ver maior: Supino reto" }));
    expect(screen.getByTestId("library-zoom")).toHaveTextContent("Supino reto");
    await userEvent.click(screen.getByTestId("library-zoom-toggle"));
    const tray = screen.getByTestId("library-selected-tray");
    expect(tray).toHaveTextContent("Agachamento livre");
    expect(tray).toHaveTextContent("Supino reto");
    await userEvent.click(within(tray).getByRole("button", { name: "Tirar Agachamento livre" }));
    await userEvent.click(screen.getByRole("button", { name: /Adicionar \(1\)/ }));
    expect(onConfirm.mock.calls[0][0].map((i: { key: string }) => i.key)).toEqual(["supino_reto"]);
  });

  it("lista compacta fica lembrada", async () => {
    localStorage.clear();
    const { unmount } = render(<CoachExerciseLibraryDialog open onOpenChange={() => {}} onConfirm={() => {}} />);
    await screen.findAllByTestId("library-card");
    await userEvent.click(screen.getByTestId("library-view-list"));
    expect(screen.queryAllByTestId("library-card")).toHaveLength(0);
    unmount();
    render(<CoachExerciseLibraryDialog open onOpenChange={() => {}} onConfirm={() => {}} />);
    await screen.findByText("Supino reto");
    expect(screen.queryAllByTestId("library-card")).toHaveLength(0);
  });
});
