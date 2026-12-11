import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  CADENCE_NOTE,
  CADENCE_PROFILES,
  CADENCE_PROFILE_LIST,
  cadenceInsight,
  cadenceNote,
  explainCadence,
  formatCadence,
  parseCadence,
} from "@/lib/cadence";
import { DEFAULT_WEEKS } from "@/lib/periodizationDefaults";
import { PeriodizationSchema } from "@/lib/protocolSchema";
import { CADENCE_PRESETS } from "@/lib/rxPresets";
import { CadenceInfoButton, CadenceNote } from "@/components/shared/CadenceInfo";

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

describe("cadências padrão e observação curta", () => {
  it("as três padrão: Força 2010, Moderada/Técnica 3110, Metabólica 1010, com a observação certa", () => {
    expect(CADENCE_PROFILE_LIST.map((p) => [p.code, p.name, p.note])).toEqual([
      ["2010", "Força", "Subida explosiva, descida controlada"],
      ["3110", "Moderada / Técnica", "Movimento mais lento"],
      ["1010", "Metabólica", "Movimento mais rápido"],
    ]);
    expect(cadenceNote("2010")).toBe(CADENCE_NOTE.power);
    expect(cadenceNote("3-1-1-0")).toBe(CADENCE_NOTE.slow); // qualquer jeito de digitar
    expect(cadenceNote("1/0/1/0")).toBe(CADENCE_NOTE.fast);
    // formato antigo dos modelos ("1s conc / 2s exc" = 2010)
    expect(cadenceNote("1s conc / 2s exc")).toBe("Subida explosiva, descida controlada");
  });

  it("as três padrão trazem 'por que funciona bem' em linguagem simples", () => {
    for (const p of CADENCE_PROFILE_LIST) {
      const i = cadenceInsight(p.code)!;
      expect(i.profile?.code).toBe(p.code);
      expect(i.why.length).toBeGreaterThan(80);
    }
    expect(CADENCE_PROFILES.forca.why).toMatch(/cargas maiores/);
    expect(CADENCE_PROFILES.tecnica.why).toMatch(/efeito mola/);
    expect(CADENCE_PROFILES.metabolica.why).toMatch(/pump/);
  });

  it("outras cadências: classificadas pelos números; entre uma coisa e outra, sem observação", () => {
    expect(cadenceNote("3010")).toBe(CADENCE_NOTE.power); // desce 3 s, sobe rápido, sem pausas
    expect(cadenceNote("30X0")).toBe(CADENCE_NOTE.power);
    expect(cadenceNote("2120")).toBe(CADENCE_NOTE.slow); // 5 s por repetição
    expect(cadenceNote("3131")).toBe(CADENCE_NOTE.slow);
    expect(cadenceNote("1010")).toBe(CADENCE_NOTE.fast);
    expect(cadenceNote("1000")).toBe(CADENCE_NOTE.fast);
    expect(cadenceNote("2020")).toBeNull(); // 4 s, sem pausa: ritmo médio
    expect(cadenceNote("1110")).toBeNull();
    // com pausa embaixo não é "explosiva": é lenta
    expect(cadenceNote("3110")).toBe(CADENCE_NOTE.slow);
    // não inventa nada para o que não dá para ler
    expect(cadenceNote("")).toBeNull();
    expect(cadenceNote("lento")).toBeNull();
    expect(cadenceNote("1s conc / 1-2s exc")).toBeNull();
    expect(cadenceInsight("2120")!.profile).toBeNull();
    expect(cadenceInsight("2120")!.why).toMatch(/mais lento/);
  });

  it("a periodização padrão segue o quadro: 2010 · 3110 · 3110 · 1010 (constante e padrão do schema iguais)", () => {
    expect(DEFAULT_WEEKS.map((w) => w.cadence)).toEqual(["2010", "3110", "3110", "1010"]);
    expect(PeriodizationSchema.parse({}).weeks.map((w) => w.cadence)).toEqual(DEFAULT_WEEKS.map((w) => w.cadence));
    expect(PeriodizationSchema.parse({}).weeks).toEqual(DEFAULT_WEEKS);
  });

  it("opções do construtor: as três padrão primeiro (com nome e observação), depois os atalhos de sempre", () => {
    expect(CADENCE_PRESETS.map((p) => p.label)).toEqual(["2010", "3110", "1010", "2120", "2121", "3131"]);
    expect(CADENCE_PRESETS.slice(0, 3).map((p) => [p.name, p.hint])).toEqual([
      ["Força", "Subida explosiva, descida controlada"],
      ["Moderada / Técnica", "Movimento mais lento"],
      ["Metabólica", "Movimento mais rápido"],
    ]);
    expect(CADENCE_PRESETS.slice(3).every((p) => !p.hint)).toBe(true);
    expect(CADENCE_PRESETS[1].patch).toEqual({ cadence: "3110" });
  });

  it("CadenceNote: mostra só a observação (o número já está no quadro); nada sem observação", () => {
    const { rerender } = render(<CadenceNote value="3110" />);
    expect(screen.getByTestId("cadence-note")).toHaveTextContent("Movimento mais lento");
    expect(screen.getByTestId("cadence-note")).not.toHaveTextContent("3110");
    rerender(<CadenceNote value="3-1-1-0" />); // qualquer jeito de digitar
    expect(screen.getByTestId("cadence-note")).toHaveTextContent("Movimento mais lento");
    rerender(<CadenceNote value="2020" />);
    expect(screen.queryByTestId("cadence-note")).toBeNull();
    rerender(<CadenceNote value="" />);
    expect(screen.queryByTestId("cadence-note")).toBeNull();
  });

  it("a bolinha ⓘ de uma cadência padrão explica tudo: ordem dos números, segundos, por que funciona e como contar", async () => {
    render(<CadenceInfoButton value="3110" />);
    await userEvent.click(screen.getByTestId("cadence-info"));
    const box = await screen.findByTestId("cadence-explanation");
    expect(screen.getByTestId("cadence-explanation-note")).toHaveTextContent("Moderada / Técnica · Movimento mais lento");
    expect(box).toHaveTextContent("descer · parar embaixo · subir · parar em cima");
    expect(box).toHaveTextContent("O zero quer dizer sem pausa");
    expect(box).toHaveTextContent("3 s descendo o peso");
    expect(box).toHaveTextContent("1 s parado com o peso embaixo");
    expect(box).toHaveTextContent("1 s subindo o peso");
    expect(box).toHaveTextContent("cerca de 5 s");
    expect(screen.getByTestId("cadence-explanation-why")).toHaveTextContent("Por que funciona bem");
    expect(screen.getByTestId("cadence-explanation-why")).toHaveTextContent("efeito mola");
    expect(box).toHaveTextContent("conte os segundos");
  });

  it("cadência fora das padrão: explica o tipo de movimento, sem prometer 'por que funciona bem'", async () => {
    render(<CadenceInfoButton value="2120" />);
    await userEvent.click(screen.getByTestId("cadence-info"));
    expect(await screen.findByTestId("cadence-explanation-note")).toHaveTextContent("Movimento mais lento");
    expect(screen.getByTestId("cadence-explanation-why")).toHaveTextContent("Como é esse ritmo");
    expect(screen.getByTestId("cadence-explanation-why")).not.toHaveTextContent("Por que funciona bem");
  });
});
