import { describe, expect, it } from "vitest";
import {
  NO_TIMING, buildCopyText, buildManipulationQuote, groupByKind, normalizeTiming, parseFormulaActives,
  persistedPurchaseType, resolveSupplementKind, supplementGoals, supplementTimingLabel, supplementUsageLine,
} from "@/lib/supplementPurchase";
import { ProtocolPayloadSchema, SupplementSchema } from "@/lib/protocolSchema";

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

  it("o parse do protocolo inteiro preserva os campos novos (Zod descarta chave desconhecida)", () => {
    const supp = {
      name: FORMULA, purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", posology: "1 dose",
      quoteQuantity: "60 doses", studentAlias: "Sublingual Manhã", goals: ["Imunidade", "Energia"],
    };
    const parsed = ProtocolPayloadSchema.parse({ setup: {}, supplements: [supp] });
    expect(parsed.supplements[0]).toMatchObject(supp);
    expect(() => SupplementSchema.parse({ name: "X", pharmaceuticalForm: "inventada" })).toThrow();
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

  it("só remove o parêntese da forma ESCOLHIDA (outro parêntese de forma fica)", () => {
    expect(parseFormulaActives("A (Sublingual) + B", "capsula")).toEqual(["A (Sublingual)", "B"]);
    expect(parseFormulaActives("A (Obs: tomar em jejum) + B", "sublingual")).toEqual(["A (Obs: tomar em jejum)", "B"]);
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
        "Posologia: 1 dose (Ao acordar)",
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
    expect(txt).not.toContain("()");
  });

  it("momento vazio / 'Sem horário' / 'Com refeição' solto: posologia sem parênteses", () => {
    for (const timing of ["", "Sem horário", "Com refeição"]) {
      const txt = buildManipulationQuote([{ name: "A + B", posology: "1 dose", timing }]);
      expect(txt).toMatch(/Posologia: 1 dose$/);
    }
  });

  it("sem posologia nem dose: não imprime a linha de posologia (nunca usa o horário no lugar)", () => {
    const txt = buildManipulationQuote([{ name: "A + B", timing: "Manhã" }]);
    expect(txt).not.toContain("Posologia");
  });

  it("prontos e farmácia: lista enxuta '- Nome — Dose'", () => {
    expect(buildCopyText("pronto", [{ name: "Creatina Monohidratada", dose: "5g" }, { name: "Ômega 3", dose: "2 cápsulas" }])).toBe(
      "Lista de suplementos:\n- Creatina Monohidratada — 5g\n- Ômega 3 — 2 cápsulas",
    );
    // Farmácia usa o mesmo formato enxuto dos prontos.
    expect(buildCopyText("farmacia", [{ name: "Dipirona", dose: "1 cp" }, { name: "Vitamina C" }])).toBe(
      "Lista de suplementos:\n- Dipirona — 1 cp\n- Vitamina C",
    );
  });
});

describe("horário exibido/copiado", () => {
  it("normalizeTiming: '(jejum)' sai; 'Outro'/vazio viram 'Sem horário'", () => {
    expect(normalizeTiming("Ao acordar (jejum)")).toBe("Ao acordar");
    expect(normalizeTiming(" Pós-treino ")).toBe("Pós-treino");
    for (const raw of ["Outro", "outros", "", "  ", undefined, null]) expect(normalizeTiming(raw)).toBe(NO_TIMING);
  });

  it("supplementTimingLabel: refeição vinculada vence; sem horário e 'Com refeição' solto viram vazio", () => {
    expect(supplementTimingLabel({ timing: "Com refeição", mealRef: "Almoço" })).toBe("Almoço");
    expect(supplementTimingLabel({ timing: "Ao acordar (jejum)" })).toBe("Ao acordar");
    for (const timing of ["Outro", "", "Sem horário", "Com refeição"]) expect(supplementTimingLabel({ timing })).toBe("");
    expect(supplementTimingLabel({})).toBe("");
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

  it("objetivos: a escolha explícita do coach vence o legado, mesmo vazia", () => {
    expect(supplementGoals({ goals: [], objective: "performance" })).toEqual([]);
    expect(supplementGoals({ goals: ["", "  ", "Sono"], objective: "performance" })).toEqual(["Sono"]);
  });
});
