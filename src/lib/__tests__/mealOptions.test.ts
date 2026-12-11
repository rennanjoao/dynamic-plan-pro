/**
 * mealOptions.test.ts
 *
 * Grupo direcionado a algumas opções da refeição ("a gordura só aparece na Opção 2"):
 *  - fica em `optionHiddenKinds` (índice da opção → grupos que NÃO aparecem nela);
 *  - só vale com 2+ opções e nunca esvazia uma opção;
 *  - o macro da refeição (Opção 1), o rótulo da opção e o resumo da refeição fechada seguem a regra;
 *  - o schema guarda o campo e tolera lixo.
 */
import { describe, it, expect } from "vitest";
import {
  canHideKindInOption, hiddenKindsForOption, isKindHiddenInOption, kindOptionsLabel, mealOptionCount,
  optionHiddenKindsOf, withKindInOption,
} from "@/lib/mealOptions";
import { mealOptionLabel } from "@/lib/foodSwaps";
import { mealFoodsPreview } from "@/lib/dietEditorView";
import { calcMealMacros } from "@/lib/macroCalc";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";
import { detectProtocolChanges } from "@/lib/protocolChangeDetector";

const food = (name: string, weight: string) => ({ name, baseName: name, isTaco: true, weight, rawWeight: parseFloat(weight) || 0 });

/** Duas opções de carbo e de proteína; gordura só tem um alimento (o cenário do coach). */
const meal = (extra: Record<string, unknown> = {}): any => ({
  name: "Almoço",
  options: [
    { kind: "carb", title: "Opção 1", items: [food("Arroz branco (cru)", "100g")] },
    { kind: "carb", title: "Opção 2", items: [food("Macarrão de trigo comum (cru)", "100g")] },
    { kind: "protein", title: "Opção 1", items: [food("Frango peito s/ pele (cru)", "150g")] },
    { kind: "protein", title: "Opção 2", items: [food("Ovo de galinha inteiro (cozido)", "100g")] },
    { kind: "fat", title: "Opção 1", items: [food("Azeite de oliva extra virgem", "10ml")] },
  ],
  ...extra,
});

describe("optionHiddenKindsOf", () => {
  it("limpa o que veio torto: só índice numérico, só lista, sem repetição nem 'other'", () => {
    const m = { optionHiddenKinds: { a: ["fat"], "1": "fat", "2": ["vegetable", "vegetable", "other"], "3": [] } };
    expect(optionHiddenKindsOf(m)).toEqual({ "2": ["veg"] });
    expect(optionHiddenKindsOf({})).toEqual({});
    expect(optionHiddenKindsOf({ optionHiddenKinds: ["fat"] })).toEqual({});
    expect(optionHiddenKindsOf(null)).toEqual({});
  });
});

describe("hiddenKindsForOption", () => {
  it("sem direcionamento nada some (padrão de sempre)", () => {
    expect(mealOptionCount(meal())).toBe(2);
    expect(hiddenKindsForOption(meal(), 0)).toEqual([]);
    expect(hiddenKindsForOption(meal(), 1)).toEqual([]);
  });

  it("gordura fora da Opção 1: some só nela", () => {
    const m = meal({ optionHiddenKinds: { "0": ["fat"] } });
    expect(hiddenKindsForOption(m, 0)).toEqual(["fat"]);
    expect(hiddenKindsForOption(m, 1)).toEqual([]);
    expect(isKindHiddenInOption(m, "fat", 0)).toBe(true);
    expect(isKindHiddenInOption(m, "fat", 1)).toBe(false);
    expect(isKindHiddenInOption(m, "carb", 0)).toBe(false);
  });

  it("com uma opção só o direcionamento não vale", () => {
    const m = meal({
      options: meal().options.filter((o: any) => o.title === "Opção 1"),
      optionHiddenKinds: { "0": ["fat"] },
    });
    expect(mealOptionCount(m)).toBe(1);
    expect(hiddenKindsForOption(m, 0)).toEqual([]);
  });

  it("nunca esvazia a opção: tirar todos os grupos é ignorado; tirar quase todos vale", () => {
    expect(hiddenKindsForOption(meal({ optionHiddenKinds: { "1": ["carb", "protein", "fat"] } }), 1)).toEqual([]);
    expect(hiddenKindsForOption(meal({ optionHiddenKinds: { "1": ["carb", "protein"] } }), 1)).toEqual(["carb", "protein"]);
  });

  it("grupo que não existe na refeição ou já foi removido por inteiro não conta", () => {
    expect(hiddenKindsForOption(meal({ optionHiddenKinds: { "0": ["veg"] } }), 0)).toEqual([]);
    const removed = meal({ hiddenKinds: ["fat"], optionHiddenKinds: { "0": ["fat"] } });
    expect(hiddenKindsForOption(removed, 0)).toEqual([]);
  });
});

describe("canHideKindInOption / withKindInOption / kindOptionsLabel", () => {
  it("a opção precisa manter ao menos um grupo", () => {
    expect(canHideKindInOption(meal(), "fat", 0)).toBe(true);
    const two = meal({ optionHiddenKinds: { "0": ["carb", "fat"] } });
    expect(canHideKindInOption(two, "protein", 0)).toBe(false); // sobraria nada
    expect(canHideKindInOption(two, "protein", 1)).toBe(true);
  });

  it("alterna e some do protocolo quando não sobra direcionamento", () => {
    const hidden = withKindInOption(meal(), "fat", 0, false);
    expect(hidden).toEqual({ "0": ["fat"] });
    const back = withKindInOption(meal({ optionHiddenKinds: hidden }), "fat", 0, true);
    expect(back).toBeUndefined();
    // mantém o que já estava
    const keep = withKindInOption(meal({ optionHiddenKinds: { "1": ["carb"] } }), "fat", 0, false);
    expect(keep).toEqual({ "0": ["fat"], "1": ["carb"] });
  });

  it("o selo do grupo diz onde ele aparece", () => {
    expect(kindOptionsLabel(meal(), "fat")).toBeNull();
    expect(kindOptionsLabel(meal({ optionHiddenKinds: { "0": ["fat"] } }), "fat")).toBe("só na Op 2");
    expect(kindOptionsLabel(meal({ optionHiddenKinds: { "0": ["fat"] } }), "carb")).toBeNull();
    const three = meal({
      options: [...meal().options, { kind: "carb", title: "Opção 3", items: [food("Batata inglesa (crua)", "200g")] }],
      optionHiddenKinds: { "0": ["fat"] },
    });
    expect(kindOptionsLabel(three, "fat")).toBe("só na Op 2 e Op 3");
  });
});

describe("o que acompanha a regra", () => {
  it("macros da refeição (Opção 1) não somam a gordura direcionada para fora dela", () => {
    const full = calcMealMacros(meal());
    const directed = calcMealMacros(meal({ optionHiddenKinds: { "0": ["fat"] } }));
    const noFat = calcMealMacros({ options: meal().options.filter((o: any) => o.kind !== "fat") });
    expect(directed.fat).toBeLessThan(full.fat);
    expect(directed.kcal).toBeLessThan(full.kcal);
    expect(directed).toEqual(noFat);
    // direcionar para a Opção 2 não muda a base da Opção 1
    expect(calcMealMacros(meal({ optionHiddenKinds: { "1": ["fat"] } }))).toEqual(full);
  });

  it("o nome da opção e o resumo da refeição fechada deixam de citar o grupo", () => {
    const m = meal({ optionHiddenKinds: { "0": ["fat"] } });
    expect(mealFoodsPreview(meal()).join(" ")).toMatch(/Azeite/);
    expect(mealFoodsPreview(m).join(" ")).not.toMatch(/Azeite/);
    expect(mealOptionLabel(m, 0)).toBe("Arroz branco + Frango peito s/ pele");
  });

  it("o título do coach numa opção de gordura direcionada para fora não vira o nome da opção", () => {
    const m = meal({ optionHiddenKinds: { "0": ["fat"] } });
    m.options[4].title = "Com azeite";
    expect(mealOptionLabel(m, 1)).toBe("Com azeite");
    expect(mealOptionLabel(m, 0)).toBe("Arroz branco + Frango peito s/ pele");
  });
});

describe("protocolo", () => {
  const parse = (extra: Record<string, unknown>) =>
    ProtocolPayloadSchema.parse({ setup: { split: "ABC", mealsCount: 2 }, meals: [{ ...meal(), ...extra }] });

  it("o schema guarda o direcionamento (não descarta ao salvar/carregar)", () => {
    expect((parse({ optionHiddenKinds: { "0": ["fat"] } }).meals[0] as any).optionHiddenKinds).toEqual({ "0": ["fat"] });
  });

  it("sem o campo continua sem o campo; valor torto vira 'sem direcionamento'", () => {
    expect("optionHiddenKinds" in parse({}).meals[0]).toBe(false);
    expect((parse({ optionHiddenKinds: "lixo" }).meals[0] as any).optionHiddenKinds).toBeUndefined();
    expect((parse({ optionHiddenKinds: { "0": "fat" } }).meals[0] as any).optionHiddenKinds).toBeUndefined();
  });

  it("mudar o direcionamento aparece como mudança da dieta para o aluno", () => {
    const base = ProtocolPayloadSchema.parse({ setup: { split: "ABC", mealsCount: 2 }, meals: [meal()] });
    const next = JSON.parse(JSON.stringify(base));
    next.meals[0].optionHiddenKinds = { "0": ["fat"] };
    const res = detectProtocolChanges(base as any, next as any);
    expect(res).toEqual([
      expect.objectContaining({ category: "dieta", label: "As opções da refeição Almoço foram reorganizadas" }),
    ]);
    expect(detectProtocolChanges(next as any, next as any)).toEqual([]);
  });
});
