/**
 * Cadência na periodização da aluna: observação curta embaixo da cadência da semana e do exercício.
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

describe("WorkoutPeriodizationView — observação da cadência", () => {
  it("a semana mostra a observação da sua cadência e ela muda ao trocar de semana", () => {
    render(<WorkoutPeriodizationView workouts={[]} periodization={periodization} initialWeek={0} renderLegacy={() => null} />);
    const note = () => screen.getByTestId("cadence-note");
    expect(note()).toHaveTextContent("Subida explosiva, descida controlada"); // Semana 1: Força 2010
    fireEvent.click(screen.getByRole("button", { name: "Semana 2" }));
    expect(note()).toHaveTextContent("Movimento mais lento"); // Moderada / Técnica 3110
    fireEvent.click(screen.getByRole("button", { name: "Semana 4" }));
    expect(note()).toHaveTextContent("Movimento mais rápido"); // Metabólica 1010
  });

  it("no cartão do exercício a observação fica DENTRO do quadro da cadência (a da semana ativa), sem linha solta embaixo", () => {
    render(<WorkoutPeriodizationView workouts={workouts} periodization={periodization} initialWeek={1} renderLegacy={() => null} />);
    const trigger = screen.queryAllByRole("button").find((b) => /Pernas/.test(b.textContent ?? ""));
    if (trigger && trigger.getAttribute("aria-expanded") === "false") fireEvent.click(trigger);
    const notes = screen.getAllByTestId("cadence-note").map((n) => n.textContent);
    // semana 2 = Moderada / Técnica (3110): uma observação na faixa da semana e outra no cartão do exercício
    expect(notes).toEqual(["Movimento mais lento", "Movimento mais lento"]);
    const box = screen.getAllByTestId("cadence-note")[1].parentElement as HTMLElement;
    expect(box).toHaveTextContent("Cadência");
    expect(box).toHaveTextContent("3110");
    // o quadro tem só o rótulo, o número e a observação (o fim do cartão fica livre para RIR e obs)
    expect(box.parentElement?.querySelectorAll("[data-testid=cadence-note]")).toHaveLength(1);
  });
});

describe("CompactWeekSelector — observação da cadência", () => {
  it("aberto, mostra a observação dentro da coluna da cadência da semana ativa", () => {
    render(<CompactWeekSelector isPeriodizationOn weeks={DEFAULT_WEEKS} activeWeek={1} onWeekChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Semana/ }));
    const note = screen.getByTestId("cadence-note");
    expect(note).toHaveTextContent("Movimento mais lento");
    const column = note.parentElement as HTMLElement;
    expect(column).toHaveTextContent("Cadência");
    expect(column).toHaveTextContent("3110");
    expect(within(column).getAllByTestId("cadence-info").length).toBeGreaterThan(0);
  });
});
