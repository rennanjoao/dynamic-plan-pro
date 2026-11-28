import { describe, expect, it } from "vitest";
import {
  buildCopyText, buildManipulationQuote, groupByKind, parseFormulaActives, persistedPurchaseType,
  resolveSupplementKind, supplementGoals, supplementUsageLine,
} from "@/lib/supplementPurchase";
import { SupplementSchema } from "@/lib/protocolSchema";

const FORMULA = "Vitamina D3 12.000 UI + Vitamina K2 MK7 300 mcg + Metilcobalamina (B12) 2 mg";

describe("leitura retrocompatível do tipo (purchaseType)", () => {
  it("valores explícitos", () => {
    expect(resolveSupplementKind({ purchaseType: "manipulacao", name: "X" })).toBe("manipulacao");
    expect(resolveSupplementKind({ purchaseType: "farmacia", name: "X" })).toBe("farmacia");
    expect(resolveSupplementKind({ purchaseType: "pronto", name: "X" })).toBe("pronto");
  });

  it("produtos_naturais é absorvido por Pronto", () => {
    expect(resolveSupplementKind({ purchaseType: "produtos_naturais", name: "Spirulina" })).toBe("pronto");
    // mesmo com cara de fórmula: o valor explícito vence a inferência
    expect(resolveSupplementKind({ purchaseType: "produtos_naturais", name: FORMULA })).toBe("pronto");
  });

  it.each([
    ["outros", FORMULA],
    [undefined, FORMULA],
    ["outros", "Vitamina D3 12.000 UI"],
    ["outros", "Vit. B12 500 mcg"],
    [undefined, "Melatonina sublingual"],
    ["outros", "Pool manipulado noite"],
  ])("legado %s com dose vazia + padrão (%s) → Manipulado", (purchaseType, name) => {
    expect(resolveSupplementKind({ purchaseType, name, dose: "" })).toBe("manipulacao");
    expect(resolveSupplementKind({ purchaseType, name })).toBe("manipulacao");
  });

  it("legado com dose preenchida, ou sem padrão → Pronto", () => {
    expect(resolveSupplementKind({ purchaseType: "outros", name: FORMULA, dose: "1 dose" })).toBe("pronto");
    expect(resolveSupplementKind({ purchaseType: "outros", name: "Creatina", dose: "" })).toBe("pronto");
    expect(resolveSupplementKind({ name: "Quinoa em pó" })).toBe("pronto"); // "ui" dentro de palavra não conta
    expect(resolveSupplementKind({})).toBe("pronto");
    expect(resolveSupplementKind(null)).toBe("pronto");
  });

  it("o schema aceita o valor novo e o legado, e os campos novos são opcionais", () => {
    expect(SupplementSchema.parse({ name: "X", purchaseType: "pronto" }).purchaseType).toBe("pronto");
    expect(SupplementSchema.parse({ name: "X", purchaseType: "produtos_naturais" }).purchaseType).toBe("produtos_naturais");
    const legacy = SupplementSchema.parse({ name: "X" });
    expect(legacy.purchaseType).toBe("outros");
    for (const k of ["pharmaceuticalForm", "posology", "quoteQuantity", "studentAlias", "goals"] as const) {
      expect(legacy[k]).toBeUndefined();
    }
  });

  it("ao editar, grava o tipo efetivo (nunca 'outros'/'produtos_naturais')", () => {
    expect(persistedPurchaseType({ purchaseType: "outros", name: FORMULA })).toBe("manipulacao");
    expect(persistedPurchaseType({ purchaseType: "produtos_naturais", name: "Spirulina" })).toBe("pronto");
    expect(persistedPurchaseType({ purchaseType: "farmacia", name: "X" })).toBe("farmacia");
  });
});

describe("parser da fórmula manipulada", () => {
  it("divide por + e mantém parênteses de ativo, como (B12)", () => {
    expect(parseFormulaActives(FORMULA)).toEqual([
      "Vitamina D3 12.000 UI", "Vitamina K2 MK7 300 mcg", "Metilcobalamina (B12) 2 mg",
    ]);
  });

  it("com forma selecionada, remove só o parêntese redundante da forma", () => {
    const f = "Vitamina D3 12.000 UI (Obs: Sublingual) + Metilcobalamina (B12) 2 mg (sublingual)";
    expect(parseFormulaActives(f, "sublingual")).toEqual(["Vitamina D3 12.000 UI", "Metilcobalamina (B12) 2 mg"]);
  });

  it("sem forma selecionada, não mexe no texto", () => {
    expect(parseFormulaActives("Vitamina D3 (Obs: Sublingual) + K2")).toEqual(["Vitamina D3 (Obs: Sublingual)", "K2"]);
    expect(parseFormulaActives("Vitamina D3 (Obs: Sublingual)", "outro")).toEqual(["Vitamina D3 (Obs: Sublingual)"]);
  });

  it("ignora + sobrando, espaços e quebras de linha", () => {
    expect(parseFormulaActives("A  +\n B + + C +", "capsula")).toEqual(["A", "B", "C"]);
    expect(parseFormulaActives("", "capsula")).toEqual([]);
  });
});

describe("separação dos grupos de cópia", () => {
  const supps = [
    { name: FORMULA, purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", quoteQuantity: "60 doses", posology: "1 dose", timing: "Ao acordar (jejum)" },
    { name: "Creatina Monohidratada", dose: "5g", purchaseType: "pronto" },
    { name: "Ômega 3", dose: "2 cápsulas", purchaseType: "produtos_naturais" },
    { name: "Dipirona", dose: "1 cp", purchaseType: "farmacia" },
    { name: "Legado A + B", purchaseType: "outros", dose: "" },
    { name: "Legado simples", purchaseType: "outros", dose: "3g" },
    { name: "Fora da compra", dose: "1", purchaseType: "pronto", needsPurchase: false },
    { name: "", purchaseType: "pronto" },
  ];

  it("agrupa em manipulacao / pronto / farmacia e respeita needsPurchase", () => {
    const g = groupByKind(supps);
    expect(g.manipulacao.map((s) => s.name)).toEqual([FORMULA, "Legado A + B"]);
    expect(g.pronto.map((s) => s.name)).toEqual(["Creatina Monohidratada", "Ômega 3", "Legado simples"]);
    expect(g.farmacia.map((s) => s.name)).toEqual(["Dipirona"]);
  });

  it("legados sem needsPurchase entram (default true); desmarcados e sem nome ficam fora", () => {
    const all = Object.values(groupByKind(supps)).flat().map((s) => s.name);
    expect(all).not.toContain("Fora da compra");
    expect(all).not.toContain("");
    expect(all).toContain("Legado simples");
  });

  it("grupo vazio não gera botão (lista vazia)", () => {
    const g = groupByKind([{ name: "Creatina", dose: "5g", purchaseType: "pronto" }]);
    expect(g.manipulacao).toHaveLength(0);
    expect(g.farmacia).toHaveLength(0);
  });
});

describe("textos de cópia", () => {
  it("manipulação: formato WhatsApp com forma, quantidade e posologia (momento)", () => {
    const txt = buildManipulationQuote([
      { name: `${FORMULA} (Obs: Sublingual)`, pharmaceuticalForm: "sublingual", quoteQuantity: "60 doses", posology: "1 dose", timing: "Ao acordar (jejum)" },
    ]);
    expect(txt).toBe(
      [
        "Olá! Gostaria de orçamento para manipulação:",
        "",
        "1) Fórmula Sublingual — 60 doses",
        "- Vitamina D3 12.000 UI",
        "- Vitamina K2 MK7 300 mcg",
        "- Metilcobalamina (B12) 2 mg",
        "Posologia: 1 dose (Ao acordar (jejum))",
      ].join("\n"),
    );
  });

  it("sem quoteQuantity: omite o trecho, sem traço sobrando", () => {
    const txt = buildManipulationQuote([{ name: "A + B", pharmaceuticalForm: "capsula", posology: "2 cápsulas" }]);
    expect(txt).toContain("1) Fórmula Cápsula\n- A\n- B\nPosologia: 2 cápsulas");
    expect(txt).not.toMatch(/—\s*\n/);
    expect(txt).not.toContain("Cápsula —");
  });

  it("sem forma: 'Fórmula' simples; vários itens numerados; posologia cai na dose legada; refeição vira o momento", () => {
    const txt = buildManipulationQuote([
      { name: "A + B", quoteQuantity: "30 doses" },
      { name: "C + D", dose: "1 cápsula", mealRef: "Jantar" },
    ]);
    expect(txt).toContain("1) Fórmula — 30 doses\n- A\n- B");
    expect(txt).toContain("2) Fórmula\n- C\n- D\nPosologia: 1 cápsula (Jantar)");
    expect(txt).not.toContain("Posologia:\n");
  });

  it("momento 'Outro' não vaza para o texto copiado", () => {
    const txt = buildManipulationQuote([{ name: "A + B", posology: "1 dose", timing: "Outro" }]);
    expect(txt).toContain("Posologia: 1 dose");
    expect(txt).not.toContain("Outro");
  });

  it("prontos e farmácia: lista enxuta '- Nome — Dose'", () => {
    expect(buildCopyText("pronto", [{ name: "Creatina Monohidratada", dose: "5g" }, { name: "Ômega 3", dose: "2 cápsulas" }])).toBe(
      "Lista de suplementos:\n- Creatina Monohidratada — 5g\n- Ômega 3 — 2 cápsulas",
    );
    expect(buildCopyText("farmacia", [{ name: "Dipirona", dose: "1 cp" }, { name: "Vitamina C" }])).toBe(
      "Lista para a farmácia:\n- Dipirona — 1 cp\n- Vitamina C",
    );
  });
});

describe("exibição ao aluno", () => {
  it("manipulado: 'Forma • posologia'; pronto: dose; sem 'Outro'", () => {
    expect(supplementUsageLine({ purchaseType: "manipulacao", name: "A + B", pharmaceuticalForm: "sublingual", posology: "1 dose" })).toBe("Sublingual • 1 dose");
    expect(supplementUsageLine({ purchaseType: "manipulacao", name: "A + B", pharmaceuticalForm: "outro", posology: "1 dose" })).toBe("1 dose");
    expect(supplementUsageLine({ purchaseType: "pronto", name: "Creatina", dose: "5g" })).toBe("5g");
  });

  it("objetivos: chips novos; sem eles, cai no campo legado (exceto 'outro')", () => {
    expect(supplementGoals({ goals: ["Sono", "Energia"], objective: "hipertrofia" })).toEqual(["Sono", "Energia"]);
    expect(supplementGoals({ objective: "hipertrofia" })).toEqual(["Hipertrofia"]);
    expect(supplementGoals({ objective: "outro" })).toEqual([]);
    expect(supplementGoals({})).toEqual([]);
  });
});
