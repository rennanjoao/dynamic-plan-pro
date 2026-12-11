/**
 * Construtor — sinalização de esforço por exercício na escala RIR (RIR 2 verde, RIR 1 laranja, RIR 0 vermelho).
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

describe("construtor — sinalização RIR do exercício", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sem sinalização, a linha não ganha nenhum selo (tela limpa)", () => {
    setup([ex("a1", "Leg Press"), ex("a2", "Cadeira extensora")]);
    expect(screen.queryByTestId("exercise-flag-pill")).toBeNull();
  });

  it("escolhe RIR 0 pelo menu ⋯ do exercício (vale só na última série, sem mexer nos outros)", async () => {
    const setPayload = setup([ex("a1", "Leg Press"), ex("a2", "Cadeira extensora")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByTestId("exercise-flag-menu"));
    // abre uma janelinha embaixo do nome do exercício (não um submenu que estoura a tela do celular)
    expect(await screen.findByTestId("exercise-flag-picker")).toBeInTheDocument();
    await userEvent.click(await screen.findByTestId("exercise-flag-rir0"));
    const exs = savedExercises(setPayload);
    expect(exs[0].flag).toBe("rir0");
    expect(exs[0].flagScope).toBeUndefined(); // sem escolha: vale o padrão do nível (RIR 0 → última série)
    expect(exs[1].flag).toBeUndefined(); // o outro exercício não muda
    expect(screen.queryByTestId("exercise-flag-picker")).toBeNull(); // fecha ao escolher
  });

  it("a janelinha explica o RIR e oferece RIR 2, RIR 1 e RIR 0 com o nome de cada um, mais 'Sem sinalização'", async () => {
    setup([ex("a1", "Leg Press")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByTestId("exercise-flag-menu"));
    expect(await screen.findByTestId("exercise-flag-picker")).toHaveTextContent("RIR é quantas repetições bem feitas ainda sobrariam");
    expect(screen.getByTestId("exercise-flag-none")).toHaveTextContent("Sem sinalização");
    expect(screen.getByTestId("exercise-flag-none")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("exercise-flag-rir2")).toHaveTextContent("RIR 2 · Confortável-pesado");
    expect(screen.getByTestId("exercise-flag-rir1")).toHaveTextContent("RIR 1 · Quase no limite");
    expect(screen.getByTestId("exercise-flag-rir0")).toHaveTextContent("RIR 0 · Falha muscular");
    expect(screen.getByTestId("exercise-flag-rir0")).toHaveAttribute("aria-checked", "false");
    // "Vale para" só aparece quando já há sinalização
    expect(screen.queryByTestId("exercise-flag-scope-last")).toBeNull();
  });

  it("com sinalização, a linha mostra o selo com a cor do nível; tocar nele troca por outra", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "rir0" })]);
    const pill = screen.getByTestId("exercise-flag-pill");
    expect(pill).toHaveTextContent("RIR 0 · última série");
    expect(pill.className).toMatch(/red/);
    await userEvent.click(pill);
    expect(await screen.findByTestId("exercise-flag-rir0")).toHaveAttribute("aria-checked", "true"); // a atual vem marcada
    await userEvent.click(await screen.findByTestId("exercise-flag-rir2"));
    expect(savedExercises(setPayload)[0].flag).toBe("rir2");
  });

  it("cores: RIR 2 verde, RIR 1 laranja, RIR 0 vermelho", () => {
    setup([ex("a1", "A", { flag: "rir2" }), ex("a2", "B", { flag: "rir1" }), ex("a3", "C", { flag: "rir0" })]);
    const pills = screen.getAllByTestId("exercise-flag-pill");
    expect(pills.map((p) => p.className.match(/emerald|orange|red/)?.[0])).toEqual(["emerald", "orange", "red"]);
    expect(pills.map((p) => p.textContent)).toEqual([
      expect.stringContaining("RIR 2 · todas as séries"),
      expect.stringContaining("RIR 1 · todas as séries"),
      expect.stringContaining("RIR 0 · última série"),
    ]);
  });

  it("'Vale para': o coach troca entre última série e todas as séries, e a janelinha continua aberta", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "rir0" })]);
    await userEvent.click(screen.getByTestId("exercise-flag-pill"));
    // o padrão do RIR 0 vem marcado
    expect(await screen.findByTestId("exercise-flag-scope-last")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("exercise-flag-scope-all")).toHaveAttribute("aria-checked", "false");
    await userEvent.click(screen.getByTestId("exercise-flag-scope-all"));
    const saved = savedExercises(setPayload)[0];
    expect(saved).toMatchObject({ flag: "rir0", flagScope: "all" });
    expect(screen.getByTestId("exercise-flag-picker")).toBeInTheDocument();
  });

  it("trocar o nível volta as séries ao padrão do novo nível (RIR 0 nunca herda 'todas' por engano)", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "rir2", flagScope: "all" })]);
    await userEvent.click(screen.getByTestId("exercise-flag-pill"));
    await userEvent.click(await screen.findByTestId("exercise-flag-rir0"));
    const saved = savedExercises(setPayload)[0];
    expect(saved.flag).toBe("rir0");
    expect(saved.flagScope).toBeUndefined();
  });

  it("'Sem sinalização' tira o nível e as séries do exercício", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "rir1", flagScope: "last" })]);
    await userEvent.click(screen.getByTestId("exercise-flag-pill"));
    await userEvent.click(await screen.findByTestId("exercise-flag-none"));
    const saved = savedExercises(setPayload)[0];
    expect(saved.flag).toBeUndefined();
    expect(saved.flagScope).toBeUndefined();
  });

  it("mover para mobilidade tira a sinalização (não vale em mobilidade)", async () => {
    const setPayload = setup([ex("a1", "Leg Press", { flag: "rir0", flagScope: "all" }), ex("a2", "Extensora")]);
    await userEvent.click(screen.getAllByTestId("exercise-menu")[0]);
    await userEvent.click(await screen.findByText("Mover para mobilidade"));
    const moved = savedExercises(setPayload).find((e: { name: string }) => e.name === "Leg Press");
    expect(moved.is_mobility).toBe(true);
    expect(moved.flag).toBeUndefined();
    expect(moved.flagScope).toBeUndefined();
  });
});
