import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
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
  workouts: [{ key: "A", focus: "Peito", exercises }],
  weekDays: { seg: "A" },
});
const setup = (exercises: unknown[]) => {
  const setPayload = vi.fn();
  render(<ConfirmProvider><WorkoutsTab payload={payloadWith(exercises)} setPayload={setPayload} coachId="c1" /></ConfirmProvider>);
  return setPayload;
};

describe("construtor — bi-set", () => {
  beforeEach(() => vi.clearAllMocks());

  it("+ Bi-set cria dois exercícios já ligados, no fim da força", async () => {
    const setPayload = setup([ex("a1", "Supino"), ex("m1", "Mobilidade", { is_mobility: true })]);
    await userEvent.click(screen.getByTestId("add-biset"));
    const exs = setPayload.mock.calls[0][0].workouts[0].exercises;
    expect(exs.map((e: { name: string }) => e.name)).toEqual(["Supino", "", "", "Mobilidade"]);
    expect(exs[1].groupId).toBeTruthy();
    expect(exs[2].groupId).toBe(exs[1].groupId);
    expect(exs[0].groupId).toBeUndefined();
  });

  it("juntar com o próximo pelo menu ⋯", async () => {
    const setPayload = setup([ex("a1", "Supino"), ex("a2", "Crucifixo"), ex("a3", "Tríceps")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByTestId("exercise-link-next"));
    const exs = setPayload.mock.calls[0][0].workouts[0].exercises;
    expect(exs[0].groupId).toBeTruthy();
    expect(exs[1].groupId).toBe(exs[0].groupId);
    expect(exs[2].groupId).toBeUndefined();
  });

  it("bi-set aparece com cabeçalho e dá para separar", async () => {
    const setPayload = setup([ex("a1", "Supino", { groupId: "g1" }), ex("a2", "Crucifixo", { groupId: "g1" }), ex("a3", "Tríceps")]);
    const header = screen.getByTestId("biset-header");
    expect(header).toHaveTextContent("Bi-set");
    expect(header).toHaveTextContent("descanso do 1º = entre eles");
    await userEvent.click(within(header).getByTestId("biset-unlink"));
    const exs = setPayload.mock.calls[0][0].workouts[0].exercises;
    expect(exs.every((e: { groupId?: string }) => !e.groupId)).toBe(true);
  });
});
