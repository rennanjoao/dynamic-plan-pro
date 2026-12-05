import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { explainCadence, formatCadence, parseCadence } from "@/lib/cadence";
import { CadenceInfoButton } from "@/components/shared/CadenceInfo";

describe("cadência para o aluno", () => {
  it("mostra curto (2120) em qualquer jeito que o coach digitar", () => {
    for (const v of ["2120", "2-1-2-0", "2/1/2/0", "2 1 2 0", "2.1.2.0", "tempo 2120"]) expect(formatCadence(v)).toBe("2120");
    expect(formatCadence("3-1-2")).toBe("312");
    expect(formatCadence("21x0")).toBe("21X0");
    // formato antigo dos modelos de periodização
    expect(formatCadence("1s conc / 2s exc")).toBe("2010");
    expect(formatCadence("1s conc / 1s exc")).toBe("1010");
    expect(formatCadence("2s excêntrica / 1s concêntrica")).toBe("2010");
  });

  it("o que não dá para resumir fica como o coach escreveu", () => {
    expect(formatCadence("1s conc / 1-2s exc")).toBe("1s conc / 1-2s exc");
    expect(formatCadence("10-0-1-0")).toBe("10-0-1-0");
    expect(formatCadence("lento")).toBe("lento");
    expect(formatCadence("")).toBe("");
    expect(parseCadence("lento")).toBeNull();
  });

  it("explica com os números do exercício, na ordem certa", () => {
    expect(explainCadence("2120")).toEqual({
      lines: ["2 s descendo o peso", "1 s parado com o peso embaixo", "2 s subindo o peso", "sem pausa em cima"],
      secondsPerRep: 5,
    });
    expect(explainCadence("30X0")!.lines).toEqual([
      "3 s descendo o peso", "sem pausa embaixo", "subindo o peso o mais rápido que conseguir, com controle", "sem pausa em cima",
    ]);
    expect(explainCadence("3-1-2")!.lines).toHaveLength(3);
    expect(explainCadence("1s conc / 1-2s exc")).toEqual({
      lines: ["1 a 2 s descendo o peso", "sem pausa embaixo", "1 s subindo o peso", "sem pausa em cima"],
      secondsPerRep: 2.5,
    });
    expect(explainCadence("1 seg")).toBeNull();
  });

  it("a bolinha ⓘ abre a explicação daquele valor", async () => {
    render(<CadenceInfoButton value="2-1-2-0" />);
    await userEvent.click(screen.getByTestId("cadence-info"));
    const box = await screen.findByTestId("cadence-explanation");
    expect(box).toHaveTextContent("Cadência2120");
    expect(box).toHaveTextContent("2 s descendo o peso");
    expect(box).toHaveTextContent("1 s parado com o peso embaixo");
    expect(box).toHaveTextContent("2 s subindo o peso");
    expect(box).toHaveTextContent("sem pausa em cima");
    expect(box).toHaveTextContent("cerca de 5 s");
  });

  it("valor que não dá para ler: explicação geral com exemplo", async () => {
    render(<CadenceInfoButton value="1 seg" />);
    await userEvent.click(screen.getByTestId("cadence-info"));
    expect(await screen.findByTestId("cadence-explanation")).toHaveTextContent("2120 = 2 s descendo");
  });
});
