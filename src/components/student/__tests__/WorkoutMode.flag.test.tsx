/**
 * Sinalização de esforço do coach no Modo Treino, na escala RIR (RIR 2 verde, RIR 1 laranja, RIR 0 vermelho).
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

describe("Modo Treino — sinalização RIR do coach", () => {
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

  it("RIR 0: selo vermelho com o texto do coach desde o início, lembrete só na última série", async () => {
    show({ flag: "rir0" });
    const badge = await screen.findByTestId("exercise-flag");
    expect(badge).toHaveTextContent("RIR 0 · Falha muscular");
    expect(badge).toHaveTextContent("Só na última série");
    expect(badge).toHaveTextContent("Você vai até o limite máximo, onde o peso não sobe mais com boa técnica.");
    expect(badge).toHaveTextContent("RIR é quantas repetições bem feitas ainda sobrariam no fim da série.");
    expect(badge.querySelector(".text-red-400")).not.toBeNull();
    expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull(); // 1ª série

    await lift(40, 1);
    expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull(); // 2ª série

    await lift(40, 2);
    const reminder = await screen.findByTestId("exercise-flag-reminder"); // 3ª = última
    expect(reminder).toHaveTextContent("Última série: RIR 0 · Falha muscular");
    expect(reminder).toHaveTextContent("Vá até o limite máximo, onde o peso não sobe mais com boa técnica.");
    // com o lembrete na tela, o selo fica só com o nome (sem repetir a explicação)
    expect(screen.getByTestId("exercise-flag")).not.toHaveTextContent("Você vai até o limite máximo");

    await lift(40, 3);
    await waitFor(() => expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull()); // terminou
  });

  it("RIR 1 (laranja): lembrete já na 1ª série, em todas as séries", async () => {
    show({ flag: "rir1" });
    const reminder = await screen.findByTestId("exercise-flag-reminder");
    expect(reminder).toHaveTextContent("RIR 1 · Quase no limite");
    expect(reminder).not.toHaveTextContent("Última série");
    expect(reminder).toHaveTextContent("só sairia mais 1 repetição limpa");
    expect(reminder.className).toMatch(/orange/);
  });

  it("RIR 2 (verde): lembrete em toda série, com o texto do coach", async () => {
    show({ flag: "rir2" });
    const reminder = await screen.findByTestId("exercise-flag-reminder");
    expect(reminder).toHaveTextContent("RIR 2 · Confortável-pesado");
    expect(reminder).toHaveTextContent("ainda conseguiria fazer 2 repetições bem feitas");
    expect(reminder.className).toMatch(/emerald/);
  });

  it("o coach pode trocar 'em quais séries vale': RIR 2 só na última, RIR 0 em todas", async () => {
    show({ flag: "rir2", flagScope: "last" });
    await screen.findByTestId("exercise-flag");
    expect(screen.queryByTestId("exercise-flag-reminder")).toBeNull(); // 1ª série
    cleanup();
    show({ flag: "rir0", flagScope: "all" });
    const reminder = await screen.findByTestId("exercise-flag-reminder");
    expect(reminder).toHaveTextContent("RIR 0 · Falha muscular");
    expect(reminder).not.toHaveTextContent("Última série");
  });

  it("uma série só: ela é a última", async () => {
    show({ flag: "rir0", sets: "1" });
    expect(await screen.findByTestId("exercise-flag-reminder")).toHaveTextContent("Última série");
  });

  it("valor desconhecido (ou das sinalizações antigas) é ignorado (nada na tela)", async () => {
    show({ flag: "failure_last" });
    await screen.findByText("Leg Press");
    expect(screen.queryByTestId("exercise-flag")).toBeNull();
  });
});
