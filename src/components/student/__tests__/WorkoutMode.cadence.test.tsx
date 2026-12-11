/**
 * Cadência no Modo Treino: valor, observação curta embaixo e bolinha ⓘ explicativa.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WorkoutMode from "../WorkoutMode";

const h = vi.hoisted(() => ({
  registerSet: vi.fn(async (..._a: unknown[]) => {}),
  removeSet: vi.fn(async (..._a: unknown[]) => {}),
  resumeSession: vi.fn(),
  startSession: vi.fn(async () => {}),
  findActiveSession: vi.fn(async () => null),
  materializeLocalSession: vi.fn(async (..._a: unknown[]) => null as string | null),
  hasLocalSession: vi.fn((..._a: unknown[]) => false),
  best: vi.fn(async (..._a: unknown[]) => ({}) as Record<string, number>),
  success: vi.fn(),
  sessionId: "S1" as string | null,
  finishSession: vi.fn(async (..._a: unknown[]) => {}),
  registerExerciseFeel: vi.fn(async (..._a: unknown[]) => {}),
}));

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: (...a: unknown[]) => h.success(...a), error: vi.fn() }) }));
vi.mock("@/hooks/useWorkoutSession", () => ({
  isSessionStale: () => false,
  useWorkoutSession: () => ({
    sessionId: h.sessionId,
    startSession: h.startSession,
    resumeSession: h.resumeSession,
    findActiveSession: h.findActiveSession,
    abandonSession: vi.fn(),
    materializeLocalSession: h.materializeLocalSession,
    hasLocalSession: h.hasLocalSession,
    getSessionSets: async () => [],
    getExerciseLoadHistory: async () => ({}),
    getExerciseBestWeights: h.best,
    registerSet: h.registerSet,
    removeSet: h.removeSet,
    finishSession: h.finishSession,
    registerExerciseFeel: h.registerExerciseFeel,
    getStreak: async () => 0,
  }),
}));
vi.mock("@/hooks/useExerciseGif", () => ({ useExerciseGif: () => null, usePreloadExerciseGif: () => undefined }));
vi.mock("@/hooks/useAdaptiveWeightStep", () => ({ useAdaptiveWeightStep: () => ({ onPointerDown: () => () => {}, onPointerUp: () => {}, onPointerLeave: () => {} }) }));
vi.mock("@/components/ConfirmProvider", () => ({ useConfirm: () => async () => false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }) }) } }));
vi.mock("@/lib/exerciseLibrary", () => ({ getLibraryEntry: async () => null, listExercisesByMuscleGroup: async () => [] }));
vi.mock("../WorkoutShareCard", () => ({ default: () => null }));


const wk = (exercise: Record<string, unknown>) => [{ key: "A", exercises: [{ name: "Leg Press", sets: "3", reps: "10", rest: "60s", ...exercise }] }];
const show = (exercise: Record<string, unknown> = {}) =>
  render(<WorkoutMode workouts={wk(exercise)} userId="u1" initialWeek={0} periodization={{ enabled: false }} onClose={() => {}} />);

// Faz uma série: digita a carga e toca em "Limpo".
async function lift(kg: number, nth: number) {
  const user = userEvent.setup();
  const weight = (await screen.findAllByRole("textbox"))[0];
  fireEvent.change(weight, { target: { value: String(kg) } });
  await user.click(await screen.findByRole("button", { name: /Limpo/ }));
  await waitFor(() => expect(h.registerSet).toHaveBeenCalledTimes(nth));
}

describe("Modo Treino — cadência com observação", () => {
  beforeEach(() => {
    cleanup(); localStorage.clear();
    h.registerSet.mockClear();
    h.sessionId = "S1"; h.best.mockResolvedValue({}); h.hasLocalSession.mockReturnValue(false); h.materializeLocalSession.mockResolvedValue(null);
  });

  it.each([
    ["2010", "Subida explosiva, descida controlada"],
    ["3110", "Movimento mais lento"],
    ["1010", "Movimento mais rápido"],
  ])("cadência %s mostra a observação '%s' embaixo", async (cadence, note) => {
    show({ cadence });
    expect(await screen.findByTestId("workout-mode-cadence")).toHaveTextContent(cadence);
    expect(screen.getByTestId("cadence-note")).toHaveTextContent(note);
  });

  it("sem cadência, nada aparece; cadência sem observação mostra só o valor", async () => {
    show();
    await screen.findByText("Leg Press");
    expect(screen.queryByTestId("workout-mode-cadence")).toBeNull();
    expect(screen.queryByTestId("cadence-note")).toBeNull();
    cleanup();
    show({ cadence: "2020" });
    expect(await screen.findByTestId("workout-mode-cadence")).toHaveTextContent("2020");
    expect(screen.queryByTestId("cadence-note")).toBeNull();
  });

  it("a bolinha explica o ritmo com 'por que funciona bem'", async () => {
    show({ cadence: "3110" });
    await userEvent.setup().click(await screen.findByTestId("cadence-info"));
    expect(await screen.findByTestId("cadence-explanation-why")).toHaveTextContent("efeito mola");
  });
});
