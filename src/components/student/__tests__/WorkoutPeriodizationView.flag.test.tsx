/**
 * Sinalização de esforço no plano com periodização: selo com explicação no cartão do exercício.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import WorkoutPeriodizationView from "../WorkoutPeriodizationView";
import { DEFAULT_WEEKS } from "@/lib/periodizationDefaults";

const periodization = { enabled: true, weeks: DEFAULT_WEEKS };
const workouts = [{
  key: "A",
  focus: "Pernas",
  exercises: [
    { name: "Leg Press", sets: "3", reps: "10", rest: "60s", flag: "failure_last" },
    { name: "Cadeira extensora", sets: "3", reps: "12", rest: "60s" },
  ],
}];

describe("WorkoutPeriodizationView — sinalização de esforço", () => {
  it("mostra o selo só no exercício sinalizado, com a explicação", () => {
    render(<WorkoutPeriodizationView workouts={workouts} periodization={periodization} renderLegacy={() => null} />);
    // abre o treino (o cartão pode estar fechado)
    const trigger = screen.queryAllByRole("button").find((b) => /Pernas/.test(b.textContent ?? ""));
    if (trigger && trigger.getAttribute("aria-expanded") === "false") fireEvent.click(trigger);
    const badges = screen.getAllByTestId("exercise-flag");
    expect(badges).toHaveLength(1);
    expect(badges[0]).toHaveTextContent("Última série até a falha");
    expect(badges[0]).toHaveTextContent("não conseguir fazer mais nenhuma repetição bem feita");
  });
});
