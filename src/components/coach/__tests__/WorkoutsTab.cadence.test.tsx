/**
 * Construtor — cadência padronizada: opções Força 2010 / Moderada-Técnica 3110 / Metabólica 1010 ao focar
 * no campo (com ou sem periodização); a observação curta fica nas opções e no balão do campo, sem poluir a linha.
 */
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
  workouts: [{ key: "A", focus: "Pernas", exercises }],
  weekDays: { seg: "A" },
});
const setup = (exercises: unknown[]) => {
  const setPayload = vi.fn();
  render(<ConfirmProvider><WorkoutsTab payload={payloadWith(exercises)} setPayload={setPayload} coachId="c1" /></ConfirmProvider>);
  return setPayload;
};
const savedExercises = (setPayload: ReturnType<typeof vi.fn>) => setPayload.mock.calls.at(-1)![0].workouts[0].exercises;


const payloadPeriod = (exercises: unknown[]) => ProtocolPayloadSchema.parse({
  setup: { split: "A", mealsCount: 4, carbCycle: false },
  workouts: [{ key: "A", focus: "Pernas", exercises }],
  weekDays: { seg: "A" },
  periodization: { enabled: true },
});

describe("construtor — cadência padronizada (sem periodização)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ao focar na cadência, mostra as três padrão com nome e observação, e depois os atalhos de sempre", async () => {
    setup([ex("a1", "Leg Press")]);
    await userEvent.click(screen.getAllByTestId("rx-cadence")[0]);
    const list = await screen.findByTestId("rx-presets-cadence");
    expect(within(list).getByTestId("rx-preset-cadence-2010")).toHaveTextContent("2010Força");
    expect(within(list).getByTestId("rx-preset-cadence-2010")).toHaveTextContent("Subida explosiva, descida controlada");
    expect(within(list).getByTestId("rx-preset-cadence-3110")).toHaveTextContent("Moderada / Técnica");
    expect(within(list).getByTestId("rx-preset-cadence-3110")).toHaveTextContent("Movimento mais lento");
    expect(within(list).getByTestId("rx-preset-cadence-1010")).toHaveTextContent("Metabólica");
    expect(within(list).getByTestId("rx-preset-cadence-1010")).toHaveTextContent("Movimento mais rápido");
    // os atalhos que já existiam continuam
    for (const old of ["2120", "2121", "3131"]) expect(within(list).getByText(old)).toBeInTheDocument();
  });

  it("escolher uma opção padrão grava a cadência só neste exercício", async () => {
    const setPayload = setup([ex("a1", "Leg Press"), ex("a2", "Cadeira extensora")]);
    await userEvent.click(screen.getAllByTestId("rx-cadence")[0]);
    await userEvent.click(await screen.findByTestId("rx-preset-cadence-3110"));
    const exs = savedExercises(setPayload);
    expect(exs[0].cadence).toBe("3110");
    expect(exs[1].cadence).toBe(""); // o outro exercício não muda
  });

  it("a linha do exercício fica limpa (a observação não ocupa espaço); aparece nas opções e no balão do campo", () => {
    setup([ex("a1", "Leg Press", { cadence: "2010" }), ex("a2", "Extensora", { cadence: "1010" }), ex("a3", "Stiff", { cadence: "2020" }), ex("a4", "Mesa", {})]);
    expect(screen.queryAllByTestId("cadence-note")).toHaveLength(0);
    const fields = screen.getAllByTestId("rx-cadence") as HTMLInputElement[];
    const title = (i: number) => fields[i].getAttribute("title");
    expect(title(0)).toBe("Subida explosiva, descida controlada");
    expect(title(1)).toBe("Movimento mais rápido");
    expect(title(2)).toBeNull(); // 2020: ritmo médio, sem observação
    expect(title(3)).toBeNull(); // sem cadência
  });
});

describe("construtor — cadência com periodização ligada", () => {
  it("campo vazio segue a semana: a linha não mostra observação (ela aparece nas semanas da periodização)", () => {
    render(<ConfirmProvider><WorkoutsTab payload={payloadPeriod([ex("a1", "Leg Press"), ex("a2", "Extensora")])} setPayload={vi.fn()} coachId="c1" /></ConfirmProvider>);
    expect(screen.queryAllByTestId("cadence-note")).toHaveLength(0);
  });

  it("as opções padrão continuam disponíveis no campo e valem nas 4 semanas deste exercício", async () => {
    const setPayload = vi.fn();
    render(<ConfirmProvider><WorkoutsTab payload={payloadPeriod([ex("a1", "Leg Press")])} setPayload={setPayload} coachId="c1" /></ConfirmProvider>);
    await userEvent.click(screen.getAllByTestId("rx-cadence")[0]);
    await userEvent.click(await screen.findByTestId("rx-preset-cadence-1010"));
    const per = setPayload.mock.calls.at(-1)![0].periodization;
    const cadences = Object.values(per.overrides as Record<string, Record<string, { cadence?: string }>>).flatMap((w) => Object.values(w).map((o) => o.cadence));
    expect(cadences).toEqual(["1010", "1010", "1010", "1010"]);
  });
});
