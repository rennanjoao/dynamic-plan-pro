import { describe, expect, it } from "vitest";
import { buildCheckinTriage, mentionsPain } from "@/lib/checkinTriage";
import { sanitizePoints } from "../../../supabase/functions/_shared/checkinPoints";

const titles = (items: { title: string }[]) => items.map((i) => i.title);

describe("triagem do topo do check-in", () => {
  it("vermelho: pediu atenção, dor, compulsão que piorou e colateral forte vêm antes do resto", () => {
    const items = buildCheckinTriage({
      payload: {
        stress: "Alto",
        compulsao_estado: "Piorou",
        compulsao_detalhes: "Ansiedade à noite",
        atencao_urgente: "Sim",
        protocolo_colaterais: "Moderado/Forte",
        treino_dificuldade: "Senti dor na lombar no stiff.",
      },
    });
    const red = items.filter((i) => i.severity === "alta");
    expect(titles(red).sort()).toEqual([
      "Colateral moderado ou forte", "Compulsão alimentar piorou", "Pediu atenção prioritária", "Relata dor ou lesão: lombar",
    ]);
    expect(items.slice(0, 4).every((i) => i.severity === "alta")).toBe(true);
    expect(items[0].title).toBe("Pediu atenção prioritária");
    expect(items.at(-1)?.title).toBe("Estresse alto");
  });

  it("dor negada não vira alerta", () => {
    expect(mentionsPain("Treinei sem dor nenhuma")).toBe(false);
    expect(mentionsPain("Não senti dor")).toBe(false);
    expect(mentionsPain("Consegui dormir bem")).toBe(false);
    expect(mentionsPain("Meu joelho está doendo")).toBe(true);
    expect(mentionsPain("Sem tempo, e com dor no ombro")).toBe(true);
  });

  it("respostas vazias ('não', 'nenhuma', 'tudo certo') não entram", () => {
    const items = buildCheckinTriage({
      payload: { dieta_dificuldade: "Nenhuma", treino_dificuldade: "não tive.", observacoes: "Tudo certo!", dieta_adesao: "100%" },
    });
    expect(items).toEqual([]);
  });

  it("texto livre aparece com as palavras dela; o que não é dor continua visível", () => {
    const items = buildCheckinTriage({
      payload: { treino_dificuldade: "Dor no joelho no agachamento. Falta tempo na quarta.", dieta_dificuldade: "O jantar é o mais difícil" },
    });
    expect(items[0]).toMatchObject({ severity: "alta", quote: "Dor no joelho no agachamento.", field: "treino_dificuldade" });
    expect(items.find((i) => i.title === "Dificuldade no treino")?.quote).toBe("Falta tempo na quarta.");
    expect(items.find((i) => i.title === "Dificuldade na dieta")?.quote).toBe("O jantar é o mais difícil");
  });

  it("a IA dá o título, só quando o trecho existe na resposta; a cor continua sendo da regra", () => {
    const payload = { dieta_dificuldade: "Não consigo preparar o jantar quando chego tarde" };
    const items = buildCheckinTriage({
      payload,
      aiPoints: [
        { area: "dieta", campo: "dieta_dificuldade", titulo: "Dificuldade de preparar o jantar", trecho: "preparar o jantar quando chego tarde", gravidade: "alta" },
        { area: "treino", campo: "dieta_dificuldade", titulo: "Inventado", trecho: "dor no ombro" },
      ],
    });
    expect(titles(items)).toEqual(["Dificuldade de preparar o jantar"]);
    expect(items[0].severity).toBe("media");
  });

  it("notas muito baixas ou em queda e lombar repetida nos exercícios de glúteo", () => {
    const items = buildCheckinTriage({
      payload: { neuro_motivacao: 4, neuro_libido: 2, neuro_memoria: 8 },
      previousPayload: { neuro_motivacao: 8, neuro_libido: 2 },
      feel: [
        { exercise_name: "Hip Thrust", felt: "lombar" },
        { exercise_name: "Hip Thrust", felt: "lombar" },
        { exercise_name: "Stiff", felt: "lombar" },
      ],
    });
    expect(items.find((i) => i.title.startsWith("Notas baixas"))?.quote).toBe("Motivação 8→4 · Libido 2/10");
    expect(titles(items)).toContain("Sentiu mais a lombar em Hip Thrust (2×)");
    expect(titles(items).join()).not.toContain("Stiff");
  });

  it("dor avisada no treino entra uma vez só, em vermelho e no topo; o resto do recado continua", () => {
    const line = "Dor em Agachamento: joelho (forte).";
    const items = buildCheckinTriage({
      payload: { stress: "Alto", compulsao_estado: "Piorou" },
      painAlerts: [{ date: "2026-12-20T12:00:00Z", text: `${line} Treino A.` }],
      notes: [
        { date: "2026-12-20T13:00:00Z", text: `${line}\nAcabei cansada` },
        { date: "2026-12-22T13:00:00Z", text: "Senti dor no ombro no final" },
      ],
    });
    expect(items[0]).toMatchObject({ severity: "alta", area: "treino" });
    expect(items[0].title).toMatch(/^Dor no treino \(forte\): joelho em Agachamento · /);
    expect(items.filter((i) => i.title.startsWith("Dor no treino"))).toHaveLength(1);
    expect(items.find((i) => i.title.startsWith("Fala de dor no recado"))).toMatchObject({ severity: "alta", quote: "Senti dor no ombro no final" });
    expect(items.find((i) => i.quote === "Acabei cansada")).toMatchObject({ severity: "media" });
  });

  it("dificuldade marcada em refeição aparece na dieta", () => {
    const items = buildCheckinTriage({ payload: { refeicoes_dificuldade: ["Almoço: sem tempo (3 dias)"] } });
    expect(items[0]).toMatchObject({ severity: "media", area: "dieta", field: "refeicoes_dificuldade", quote: "Almoço: sem tempo (3 dias)" });
  });

  it("o servidor descarta ponto sem trecho real, área ou campo desconhecidos", () => {
    const payload = { observacoes: "Vou viajar na próxima semana" };
    expect(sanitizePoints([
      { area: "rotina", campo: "observacoes", titulo: "Viagem na próxima semana", trecho: "vou VIAJAR na proxima semana" },
      { area: "rotina", campo: "observacoes", titulo: "Inventado", trecho: "machuquei o pé" },
      { area: "outra", campo: "observacoes", titulo: "x", trecho: "viajar" },
      { area: "rotina", campo: "senha", titulo: "x", trecho: "viajar" },
    ], payload)).toEqual([
      { area: "rotina", campo: "observacoes", titulo: "Viagem na próxima semana", trecho: "vou VIAJAR na proxima semana" },
    ]);
  });
});
