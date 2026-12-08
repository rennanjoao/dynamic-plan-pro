/** Modo Treino — bi-set: depois da série do 1º, vai direto para o 2º, sem descanso. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WorkoutMode from "../WorkoutMode";

const h = vi.hoisted(() => ({ registerSet: vi.fn(async (..._a: unknown[]) => {}), toast: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign((...a: unknown[]) => h.toast(...a), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/hooks/useWorkoutSession", () => ({
  isSessionStale: () => false,
  useWorkoutSession: () => ({
    sessionId: "S1", startSession: async () => {}, resumeSession: vi.fn(), findActiveSession: async () => null, abandonSession: vi.fn(),
    materializeLocalSession: async () => null, hasLocalSession: () => false, getSessionSets: async () => [],
    getExerciseLoadHistory: async () => ({}), getExerciseBestWeights: async () => ({}),
    registerSet: h.registerSet, removeSet: vi.fn(), finishSession: vi.fn(), getStreak: async () => 0,
  }),
}));
vi.mock("@/hooks/useExerciseGif", () => ({ useExerciseGif: () => null, usePreloadExerciseGif: () => undefined }));
vi.mock("@/hooks/useAdaptiveWeightStep", () => ({ useAdaptiveWeightStep: () => ({ onPointerDown: () => () => {}, onPointerUp: () => {}, onPointerLeave: () => {} }) }));
vi.mock("@/components/ConfirmProvider", () => ({ useConfirm: () => async () => false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }) }) } }));
vi.mock("@/lib/exerciseLibrary", () => ({ getLibraryEntry: async () => null, listExercisesByMuscleGroup: async () => [] }));
vi.mock("../WorkoutShareCard", () => ({ default: () => null }));

const workout = [{ key: "A", exercises: [
  { name: "Supino", sets: "3", reps: "10", rest: "", groupId: "g1" },
  { name: "Crucifixo", sets: "3", reps: "12", rest: "60s", groupId: "g1" },
  { name: "Tríceps", sets: "3", reps: "12", rest: "60s" },
] }];

async function lift(kg: number) {
  const user = userEvent.setup();
  const weight = (await screen.findAllByRole("textbox"))[0];
  fireEvent.change(weight, { target: { value: String(kg) } });
  await user.click(await screen.findByRole("button", { name: /Limpo/ }));
}

describe("Modo Treino — bi-set", () => {
  beforeEach(() => { cleanup(); localStorage.clear(); h.registerSet.mockClear(); h.toast.mockClear(); });

  it("mostra o bi-set e, depois da série do 1º, vai direto para o 2º", async () => {
    render(<WorkoutMode workouts={workout} userId="u1" initialWeek={0} periodization={{ enabled: false }} onClose={() => {}} />);
    expect(await screen.findByTestId("workout-mode-biset")).toHaveTextContent("Bi-set 1/2");
    expect(screen.getByTestId("workout-mode-biset")).toHaveTextContent("vai direto para Crucifixo");
    await lift(30);
    await waitFor(() => expect(h.registerSet).toHaveBeenCalledWith(expect.objectContaining({ exerciseName: "Supino", setNumber: 1 })));
    await waitFor(() => expect(screen.getByTestId("workout-mode-biset")).toHaveTextContent("Bi-set 2/2"));
    expect(screen.getByTestId("workout-mode-biset")).toHaveTextContent("descanse depois desta série");
    expect(h.toast).toHaveBeenCalledWith("Agora: Crucifixo", expect.objectContaining({ description: expect.stringContaining("sem descanso") }));
    await lift(10);
    await waitFor(() => expect(h.registerSet).toHaveBeenLastCalledWith(expect.objectContaining({ exerciseName: "Crucifixo", setNumber: 1 })));
    // No último do bi-set fica no mesmo exercício (descanso).
    expect(screen.getByTestId("workout-mode-biset")).toHaveTextContent("Bi-set 2/2");
  });

  it("com descanso entre eles (20s): descansa no 1º e o selo avisa", async () => {
    const w = [{ key: "A", exercises: [
      { name: "Supino", sets: "3", reps: "10", rest: "20s", groupId: "g1" },
      { name: "Crucifixo", sets: "3", reps: "12", rest: "40s", groupId: "g1" },
    ] }];
    render(<WorkoutMode workouts={w} userId="u1" initialWeek={0} periodization={{ enabled: false }} onClose={() => {}} />);
    expect(await screen.findByTestId("workout-mode-biset")).toHaveTextContent("descanse 20s e vá para Crucifixo");
    await lift(30);
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith("Descanse 20s e vá para Crucifixo", expect.anything()));
    // Continua no 1º enquanto descansa os 20s.
    expect(screen.getByTestId("workout-mode-biset")).toHaveTextContent("Bi-set 1/2");
  });
});
