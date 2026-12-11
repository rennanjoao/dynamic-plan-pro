/**
 * Construtor — sinalização de esforço por exercício (ex.: "Última série até a falha").
 * Pelo menu ⋯ do exercício; a linha só ganha um selo quando há sinalização.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/coach/ExercisePickerInput", () => ({ ExercisePickerInput: ({ value }: { value: string }) => <span>{value}</span> }));
vi.mock("@/components/coach/ExerciseSubstitutesPopover", () => ({ ExerciseSubstitutesPopover: () => null }));
vi.mock("@/components/coach/CoachExerciseLibraryDialog", () => ({ CoachExerciseLibraryDialog: () => null }));
vi.mock("@/components/coach/MobilityTemplateBar", () => ({ MobilityTemplateBar: () => null }));
vi.mock("@/components/coach/WorkoutTemplateQuickPicker", () => ({ WorkoutTemplateQuickPicker: () => null }));
vi.mock("@/components/coach/PeriodizationTemplateQuickPicker", () => ({ PeriodizationTemplateQuickPicker: () => null }));
vi.mock("../WorkoutPeriodizationEditor", () => ({ default: () => null }));
vi.mock("../protocol-builder/WeeklyVolumeDashboard", () => ({ WeeklyVolumeDashboard: () => null }));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: { from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }) } }));

import { ConfirmProvider } from "@/components/ConfirmProvider";
import { WorkoutsTab } from "../protocol-builder/WorkoutsTab";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";

const ex = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ __id: id, name, sets: "3", reps: "10", cadence: "", rest: "60s", notes: "", is_mobility: false, ...extra });
const payloadWith = (exercises: unknown[]) => ProtocolPayloadSchema.parse({
  setup: { split: "A", mealsCount: 4, carbCycle: false },
  workouts: [{ key: "A", focus: "Pernas", exercises }],
  weekDays: { seg: "A" },
});
const setup = (exercises: unknown[]) => {
  const setPayload = vi.fn();
  render(<ConfirmProvider><WorkoutsTab payload={payloadWith(exercises)} setPayload={setPayload} coachId="c1" /></ConfirmProvider>);
  return setPayload;
};
const savedExercises = (setPayload: ReturnType<typeof vi.fn>) => setPayload.mock.calls.at(-1)![0].workouts[0].exercises;

describe("construtor — sinalização do exercício", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sem sinalização, a linha não ganha nenhum selo (tela limpa)", () => {
    setup([ex("a1", "Leg Press"), ex("a2", "Cadeira extensora")]);
    expect(screen.queryByTestId("exercise-flag-pill")).toBeNull();
  });

  it("escolhe 'Última série até a falha' pelo menu ⋯ do exercício", async () => {
    const setPayload = setup([ex("a1", "Leg Press"), ex("a2", "Cadeira extensora")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByTestId("exercise-flag-menu"));
    // abre uma janelinha embaixo do nome do exercício (não um submenu que estoura a tela do celular)
    expect(await screen.findByTestId("exercise-flag-picker")).toBeInTheDocument();
    await userEvent.click(await screen.findByTestId("exercise-flag-failure_last"));
    const exs = savedExercises(setPayload);
    expect(exs[0].flag).toBe("failure_last");
    expect(exs[1].flag).toBeUndefined(); // o outro exercício não muda
    expect(screen.queryByTestId("exercise-flag-picker")).toBeNull(); // fecha ao escolher
  });

  it("a janelinha oferece as três sinalizações em português simples, mais 'Sem sinalização'", async () => {
    setup([ex("a1", "Leg Press")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByTestId("exercise-flag-menu"));
    expect(await screen.findByTestId("exercise-flag-none")).toHaveTextContent("Sem sinalização");
    expect(screen.getByTestId("exercise-flag-none")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("exercise-flag-failure_last")).toHaveTextContent("Última série até a falha");
    expect(screen.getByTestId("exercise-flag-failure_all")).toHaveTextContent("Todas as séries até a falha");
    expect(screen.getByTestId("exercise-flag-stop_before_failure")).toHaveTextContent("Pare antes da falha");
    expect(screen.getByTestId("exercise-flag-failure_last")).toHaveAttribute("aria-checked", "false");
  });

  it("com sinalização, a linha mostra um selo; tocar nele troca por outra", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "failure_last" })]);
    const pill = screen.getByTestId("exercise-flag-pill");
    expect(pill).toHaveTextContent("Última série até a falha");
    await userEvent.click(pill);
    expect(await screen.findByTestId("exercise-flag-failure_last")).toHaveAttribute("aria-checked", "true"); // a atual vem marcada
    await userEvent.click(await screen.findByTestId("exercise-flag-stop_before_failure"));
    expect(savedExercises(setPayload)[0].flag).toBe("stop_before_failure");
  });

  it("'Sem sinalização' tira a sinalização do exercício", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "failure_all" })]);
    await userEvent.click(screen.getByTestId("exercise-flag-pill"));
    await userEvent.click(await screen.findByTestId("exercise-flag-none"));
    expect(savedExercises(setPayload)[0].flag).toBeUndefined();
  });

  it("mover para mobilidade tira a sinalização (não vale em mobilidade)", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "failure_last" }), ex("a2", "Extensora")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByText("Mover para mobilidade"));
    const moved = savedExercises(setPayload).find((e: { name: string }) => e.name === "Leg Press");
    expect(moved.is_mobility).toBe(true);
    expect(moved.flag).toBeUndefined();
  });
});
