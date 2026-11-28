import { describe, expect, it } from "vitest";
import { buildSupplementRows } from "../protocolXlsx";
import { SupplementSchema } from "../protocolSchema";

const FORMULA = "Vitamina D3 12.000 UI + Vitamina K2 MK7 300 mcg";
const parse = (o: Record<string, unknown>) => SupplementSchema.parse(o);

describe("Excel — aba Suplementos", () => {
  it("manipulado: a posologia vai na coluna Dose (a dose fica vazia) e os campos novos são exportados", () => {
    const [row] = buildSupplementRows([
      parse({
        name: FORMULA, purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", posology: "1 dose",
        quoteQuantity: "60 doses", studentAlias: "Sublingual Manhã", timing: "Ao acordar (jejum)", notes: "30 min antes do café",
      }),
    ]);
    expect(row).toEqual({
      "Nome": FORMULA,
      "Dose": "1 dose",
      "Horário": "Ao acordar",
      "Observações": "30 min antes do café",
      "Tipo": "Manipulado",
      "Forma": "Sublingual",
      "Qtd. cotação": "60 doses",
      "Apelido (aluno)": "Sublingual Manhã",
    });
  });

  it("mantém a ordem original das 4 primeiras colunas", () => {
    const [row] = buildSupplementRows([parse({ name: "Creatina", dose: "5g", purchaseType: "pronto" })]);
    expect(Object.keys(row).slice(0, 4)).toEqual(["Nome", "Dose", "Horário", "Observações"]);
  });

  it("pronto/farmácia usam a dose; refeição vinculada vira 'Com <refeição>'; 'Outro' não vaza", () => {
    const rows = buildSupplementRows([
      parse({ name: "Ômega 3", dose: "2 cápsulas", purchaseType: "produtos_naturais", timing: "Com refeição", mealRef: "Almoço" }),
      parse({ name: "Dipirona", dose: "1 cp", purchaseType: "farmacia", timing: "Outro" }),
    ]);
    expect(rows[0]).toMatchObject({ "Dose": "2 cápsulas", "Horário": "Com Almoço", "Tipo": "Pronto" });
    expect(rows[1]).toMatchObject({ "Dose": "1 cp", "Horário": "", "Tipo": "Farmácia" });
    expect(JSON.stringify(rows)).not.toContain("Outro");
  });

  it("legado sem campos novos continua exportando (tipo inferido) e forma 'outro' sai vazia", () => {
    const [legacy, other] = buildSupplementRows([
      parse({ name: FORMULA, dose: "", timing: "Manhã" }),
      parse({ name: "A + B", purchaseType: "manipulacao", pharmaceuticalForm: "outro", posology: "1 dose" }),
    ]);
    expect(legacy).toMatchObject({ "Tipo": "Manipulado", "Forma": "", "Qtd. cotação": "", "Apelido (aluno)": "", "Horário": "Manhã" });
    expect(other["Forma"]).toBe("");
  });

  it("lista vazia ou ausente → sem linhas", () => {
    expect(buildSupplementRows([])).toEqual([]);
    expect(buildSupplementRows(undefined)).toEqual([]);
    expect(buildSupplementRows(null)).toEqual([]);
  });
});
