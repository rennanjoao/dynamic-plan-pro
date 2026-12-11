/**
 * Sinalização de esforço do coach no Modo Treino (ex.: "Última série até a falha").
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

describe("Modo Treino — sinalização de esforço do coach", () => {
  beforeEach(() => {
    cleanup(); localStorage.clear();
    h.registerSet.mockClear();
    h.sessionId = "S1"; h.best.mockResolvedValue({}); h.hasLocalSession.mockReturnValue(false); h.materializeLocalSession.mockResolvedValue(null);
  });

  it("sem sinalização, nada aparece (tela como sempre)", async () => {
    show();
    await screen.findByText("Leg Press");
    expect(screen.queryByTestId("exercise-flag")).toBeNull();
    expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull();
  });

  it("última série até a falha: selo com explicação desde o início, lembrete só na última série", async () => {
    show({ flag: "failure_last" });
    const badge = await screen.findByTestId("exercise-flag");
    expect(badge).toHaveTextContent("Última série até a falha");
    expect(badge).toHaveTextContent("Na última, continue até não conseguir fazer mais nenhuma repetição bem feita");
    expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull(); // 1ª série

    await lift(40, 1);
    expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull(); // 2ª série

    await lift(40, 2);
    const reminder = await screen.findByTestId("exercise-flag-reminder"); // 3ª = última
    expect(reminder).toHaveTextContent("Última série: vá até a falha");
    expect(reminder).toHaveTextContent("Se a técnica piorar, pare");
    // com o lembrete na tela, o selo fica só com o nome (sem repetir a explicação)
    expect(screen.getByTestId("exercise-flag")).not.toHaveTextContent("Na última, continue");

    await lift(40, 3);
    await waitFor(() => expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull()); // terminou
  });

  it("todas as séries até a falha: lembrete já na 1ª série", async () => {
    show({ flag: "failure_all" });
    expect(await screen.findByTestId("exercise-flag-reminder")).toHaveTextContent("Vá até a falha nesta série");
  });

  it("pare antes da falha: lembrete em toda série, com o limite explicado", async () => {
    show({ flag: "stop_before_failure" });
    expect(await screen.findByTestId("exercise-flag-reminder")).toHaveTextContent("1 ou 2 repetições sobrando");
  });

  it("uma série só: ela é a última", async () => {
    show({ flag: "failure_last", sets: "1" });
    expect(await screen.findByTestId("exercise-flag-reminder")).toHaveTextContent("Última série");
  });

  it("valor desconhecido na sinalização é ignorado (nada na tela)", async () => {
    show({ flag: "valor_do_futuro" });
    await screen.findByText("Leg Press");
    expect(screen.queryByTestId("exercise-flag")).toBeNull();
  });
});
