/**
 * Cadência na periodização da aluna: o número (semana e exercício) é tocável e abre o balão com
 * "como executar" resumido. Nenhuma observação escrita dentro dos quadros, para eles não mudarem de tamanho.
 * Força 2010 · Moderada/Técnica 3110 · Metabólica 1010.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import WorkoutPeriodizationView from "../WorkoutPeriodizationView";
import { CompactWeekSelector } from "../CompactWeekSelector";
import { DEFAULT_WEEKS } from "@/lib/periodizationDefaults";

const periodization = { enabled: true, weeks: DEFAULT_WEEKS };
const workouts = [{
  key: "A",
  focus: "Pernas",
  exercises: [{ name: "Leg Press", sets: "3", reps: "10", rest: "60s", cadence: "1010" }],
}];

describe("WorkoutPeriodizationView — cadência tocável", () => {
  it("a semana mostra só o número; tocar nele abre a observação da semana, que muda ao trocar de semana", () => {
    render(<WorkoutPeriodizationView workouts={[]} periodization={periodization} initialWeek={0} renderLegacy={() => null} />);
    expect(screen.queryByTestId("cadence-note")).toBeNull();
    const open = () => { fireEvent.click(screen.getByTestId("cadence-value")); return screen.getByTestId("cadence-explanation-note"); };
    expect(screen.getByTestId("cadence-value")).toHaveTextContent("2010");
    expect(open()).toHaveTextContent("Subida explosiva, descida controlada"); // Semana 1: Força 2010
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Semana 2" }));
    expect(screen.getByTestId("cadence-value")).toHaveTextContent("3110");
    expect(open()).toHaveTextContent("Movimento mais lento"); // Moderada / Técnica 3110
  });

  it("no cartão do exercício o quadro da cadência tem só rótulo e número (sem linha de observação)", () => {
    render(<WorkoutPeriodizationView workouts={workouts} periodization={periodization} initialWeek={1} renderLegacy={() => null} />);
    const trigger = screen.queryAllByRole("button").find((b) => /Pernas/.test(b.textContent ?? ""));
    if (trigger && trigger.getAttribute("aria-expanded") === "false") fireEvent.click(trigger);
    // semana 2 = Moderada / Técnica (3110): faixa da semana + cartão do exercício, os dois só com o número
    expect(screen.queryAllByTestId("cadence-note")).toHaveLength(0);
    const values = screen.getAllByTestId("cadence-value");
    expect(values.map((v) => v.textContent)).toEqual(["3110", "3110"]);
    const box = values[1].parentElement as HTMLElement;
    expect(box.parentElement).toHaveTextContent("Cadência");
    expect(box).not.toHaveTextContent("Movimento mais lento");
    fireEvent.click(values[1]);
    expect(screen.getByTestId("cadence-howto")).toHaveTextContent("Desça em 3 s, pare 1 s embaixo, suba em 1 s.");
  });
});

describe("CompactWeekSelector — cadência tocável", () => {
  it("aberto, a coluna da cadência da semana ativa mostra só o número; a observação vem no toque", () => {
    render(<CompactWeekSelector isPeriodizationOn weeks={DEFAULT_WEEKS} activeWeek={1} onWeekChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Semana/ }));
    expect(screen.queryByTestId("cadence-note")).toBeNull();
    const value = screen.getByTestId("cadence-value");
    expect(value).toHaveTextContent("3110");
    const column = value.closest("div") as HTMLElement;
    expect(column).toHaveTextContent("Cadência");
    expect(within(column).getAllByTestId("cadence-info").length).toBeGreaterThan(0);
    fireEvent.click(value);
    expect(screen.getByTestId("cadence-explanation-note")).toHaveTextContent("Movimento mais lento");
  });
});
