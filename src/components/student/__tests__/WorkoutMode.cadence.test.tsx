/**
 * Cadência no Modo Treino: o número é tocável (e a bolinha ⓘ também) e abre um balão com "como executar"
 * resumido; a observação NÃO fica escrita na tela, para o bloco do exercício não crescer.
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
    ["2010", "Subida explosiva, descida controlada", "Desça em 2 s, suba em 1 s, sem pausas."],
    ["3110", "Movimento mais lento", "Desça em 3 s, pare 1 s embaixo, suba em 1 s."],
    ["1010", "Movimento mais rápido", "Desça em 1 s, suba em 1 s, sem pausas."],
  ])("cadência %s: nada escrito embaixo; tocar no número mostra '%s' e como executar", async (cadence, note, steps) => {
    show({ cadence });
    expect(await screen.findByTestId("workout-mode-cadence")).toHaveTextContent(cadence);
    // a tela não ganha linha nenhuma: observação só dentro do balão
    expect(screen.queryByTestId("cadence-note")).toBeNull();
    expect(screen.getByTestId("workout-mode-cadence")).not.toHaveTextContent(note);
    await userEvent.setup().click(screen.getByTestId("cadence-value"));
    expect(await screen.findByTestId("cadence-explanation-note")).toHaveTextContent(note);
    expect(screen.getByTestId("cadence-howto")).toHaveTextContent(steps);
  });

  it("sem cadência, nada aparece; cadência sem tipo reconhecido abre só os passos", async () => {
    show();
    await screen.findByText("Leg Press");
    expect(screen.queryByTestId("workout-mode-cadence")).toBeNull();
    expect(screen.queryByTestId("cadence-value")).toBeNull();
    cleanup();
    show({ cadence: "2020" });
    expect(await screen.findByTestId("workout-mode-cadence")).toHaveTextContent("2020");
    expect(screen.queryByTestId("cadence-note")).toBeNull();
    await userEvent.setup().click(screen.getByTestId("cadence-value"));
    expect(await screen.findByTestId("cadence-howto")).toHaveTextContent("Desça em 2 s, suba em 2 s, sem pausas.");
    expect(screen.queryByTestId("cadence-explanation-note")).toBeNull();
  });

  it("a bolinha abre o mesmo balão; 'por que funciona bem' fica em 'Ver explicação completa'", async () => {
    show({ cadence: "3110" });
    await userEvent.setup().click(await screen.findByTestId("cadence-info"));
    expect(await screen.findByTestId("cadence-howto")).toBeInTheDocument();
    expect(screen.queryByTestId("cadence-explanation-why")).toBeNull();
    await userEvent.setup().click(screen.getByTestId("cadence-more"));
    expect(await screen.findByTestId("cadence-explanation-why")).toHaveTextContent("efeito mola");
  });
});
