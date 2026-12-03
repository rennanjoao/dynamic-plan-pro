import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/components/coach/PrivacyMode", () => ({ Private: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

import { EnergyBaseCard } from "../EnergyBaseCard";
import { WorkoutDurationChip } from "../WorkoutDurationChip";
import { buildBasePayload } from "@/lib/protocolSchema";
import type { StudentContext } from "@/lib/studentContext";

const ctx: StudentContext = {
  goal: null, injuries: null, allergies: null, trainingDays: null, level: null,
  weightKg: 80, weightSource: "anamnesis", weightAt: null, heightCm: 180, ageYears: 30, sex: "M",
  sessionMinutes: 45, lastCheckinAt: null, anamnesisAt: null, hasAnamnesis: true,
};

describe("EnergyBaseCard", () => {
  it("mostra basal, gasto e a sugestão 2/1/4 g/kg e preenche a meta", () => {
    const payload = buildBasePayload({ split: "ABC", mealsCount: 5, carbCycle: false });
    const setPayload = vi.fn();
    render(<EnergyBaseCard ctx={ctx} payload={payload} setPayload={setPayload} />);
    expect(screen.getByTestId("energy-bmr").textContent).toBe("~1.780");
    expect(screen.getByTestId("energy-suggestion").textContent).toContain("P 160g · G 80g · C 320g");
    fireEvent.click(screen.getByTestId("energy-apply"));
    expect(setPayload.mock.calls[0][0].macros).toMatchObject({ protein: 160, fat: 80, carbs: 320, calories: 160 * 4 + 320 * 4 + 80 * 9 });
  });

  it("sem altura/idade avisa o que falta e ainda sugere pelo peso", () => {
    const payload = buildBasePayload({ split: "ABC", mealsCount: 5, carbCycle: false });
    render(<EnergyBaseCard ctx={{ ...ctx, heightCm: null, ageYears: null }} payload={payload} setPayload={vi.fn()} />);
    expect(screen.getByText(/falta altura, idade/)).toBeTruthy();
    expect(screen.getByTestId("energy-suggestion")).toBeTruthy();
  });
});

describe("WorkoutDurationChip", () => {
  const day = { key: "A", exercises: [
    { name: "Levantamento terra", sets: "4", reps: "6", rest: "2 min" },
    { name: "Leg press", sets: "4", reps: "12", rest: "90s" },
    { name: "Cadeira flexora", sets: "3", reps: "12", rest: "60s" },
  ] };

  it("mostra o tempo médio e o aeróbico ligado ao treino", () => {
    render(<WorkoutDurationChip day={day} cardio={[{ duration: "20 min", workoutKey: "A", associationType: "workout" }]} />);
    const chip = screen.getByTestId("workout-duration-A");
    expect(chip.textContent).toMatch(/~\d+ min/);
    expect(chip.textContent).toContain("+ 20 aeróbico");
  });

  it("avisa quando passa do tempo que o aluno tem", () => {
    render(<WorkoutDurationChip day={day} cardio={[{ duration: "30 min", workoutKey: "A" }]} sessionLimitMin={40} />);
    expect(screen.getByTestId("workout-duration-A").textContent).toContain("acima dos 40 min do aluno");
  });

  it("treino vazio não mostra nada", () => {
    const { container } = render(<WorkoutDurationChip day={{ key: "B", exercises: [{ name: "" }] }} />);
    expect(container.textContent).toBe("");
  });
});
