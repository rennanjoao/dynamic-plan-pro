import { describe, it, expect } from "vitest";
import {
  FRUIT_SWAP_POOL, autoFruitSwaps, dominantMacroOf, equivalentGrams, filledOptionsByKind, fruitKeyOf,
  getItemSwaps, mealOptionCount, mealOptionLabel, pickOption, roundGramsForStudent, swapWeightText,
} from "@/lib/foodSwaps";
import { calcItemMacros, itemMacrosPerGram } from "@/lib/macroCalc";

const taco = (name: string, weight = "", extra: Record<string, unknown> = {}) => ({
  name, baseName: name, isTaco: true, weight, ...extra,
});
const banana100 = taco("Banana prata (crua)", "100g", { rawWeight: 100 });

describe("roundGramsForStudent — o aluno lê gramas de 5 em 5", () => {
  it("arredonda para o múltiplo de 5 mais próximo", () => {
    expect(roundGramsForStudent(123)).toBe(125);
    expect(roundGramsForStudent(112)).toBe(110);
    expect(roundGramsForStudent(114)).toBe(115);
    expect(roundGramsForStudent(350)).toBe(350);
    expect(roundGramsForStudent(10)).toBe(10);
  });
  it("abaixo de 10 g mantém número inteiro (3 g não vira 5 g)", () => {
    expect(roundGramsForStudent(3)).toBe(3);
    expect(roundGramsForStudent(7.4)).toBe(7);
    expect(roundGramsForStudent(9.6)).toBe(10);
  });
  it("valor inválido vira 0", () => {
    expect(roundGramsForStudent(0)).toBe(0);
    expect(roundGramsForStudent(-5)).toBe(0);
    expect(roundGramsForStudent(NaN)).toBe(0);
  });
});

describe("fruitKeyOf — qual fruta da lista pronta é o alimento", () => {
  it("reconhece as 7 frutas da lista pelo nome da tabela", () => {
    for (const f of FRUIT_SWAP_POOL) expect(fruitKeyOf(f.name)).toBe(f.key);
  });
  it("aceita o item inteiro; a variedade não importa (mamão formosa também é mamão)", () => {
    expect(fruitKeyOf(taco("Mamão papaia"))).toBe("mamao");
    expect(fruitKeyOf({ name: "x", baseName: "Mamão formosa" })).toBe("mamao");
    expect(fruitKeyOf(taco("Banana nanica (crua)"))).toBe("banana");
  });
  it("quem prescreve mamão formosa recebe as outras 6 frutas (nenhum mamão)", () => {
    const keys = autoFruitSwaps(taco("Mamão formosa", "200g")).map((s) => fruitKeyOf(s));
    expect(keys).toHaveLength(6);
    expect(keys).not.toContain("mamao");
  });
  it("não confunde 'Laranja pera' com pera, nem alimento que não é fruta", () => {
    expect(fruitKeyOf("Laranja pera")).toBeNull();
    expect(fruitKeyOf("Arroz branco (cru)")).toBeNull();
    expect(fruitKeyOf("")).toBeNull();
    expect(fruitKeyOf(undefined)).toBeNull();
  });
});

describe("getItemSwaps — trocas que o aluno enxerga", () => {
  it("fruta da lista, sem trocas do coach: as outras 6 frutas, automáticas", () => {
    const sw = getItemSwaps(banana100);
    expect(sw.auto).toBe(true);
    expect(sw.explicit).toBe(false);
    expect(sw.list).toHaveLength(6);
    expect(sw.list.map((s) => fruitKeyOf(s))).not.toContain("banana");
    expect(sw.list.every((s) => s.auto === true && !s.weight)).toBe(true);
  });
  it("alimento que não é fruta e sem troca: lista vazia", () => {
    expect(getItemSwaps(taco("Arroz branco (cru)", "100g")).list).toEqual([]);
  });
  it("formato antigo (`substitution`) continua valendo, com peso fixo", () => {
    const item = { ...taco("Arroz branco (cru)", "100g"), substitution: taco("Macarrão de trigo comum (cru)", "100g") };
    const sw = getItemSwaps(item);
    expect(sw.list).toHaveLength(1);
    expect(sw.list[0].weight).toBe("100g");
    expect(sw.explicit).toBe(false);
  });
  it("fruta com troca antiga: troca antiga + frutas automáticas, sem repetir a mesma fruta", () => {
    const item = { ...banana100, substitution: taco("Morango", "300g") };
    const sw = getItemSwaps(item);
    expect(sw.list).toHaveLength(6); // morango (do coach) + 5 automáticas
    expect(sw.list.filter((s) => fruitKeyOf(s) === "morango")).toHaveLength(1);
    expect(sw.list[0].weight).toBe("300g");
  });
  it("lista do coach (`substitutions`) vale no lugar de tudo — vazia = sem trocas", () => {
    const only = { ...banana100, substitutions: [taco("Morango")] };
    expect(getItemSwaps(only).list.map((s) => s.name)).toEqual(["Morango"]);
    expect(getItemSwaps(only).explicit).toBe(true);
    expect(getItemSwaps({ ...banana100, substitutions: [] }).list).toEqual([]);
  });
  it("na lista do coach, entrada sem nome some e a própria fruta do alimento não vira troca", () => {
    const item = { ...banana100, substitutions: [{ name: "", baseName: "" }, taco("Banana prata (crua)"), taco("Pera (com casca)")] };
    expect(getItemSwaps(item).list.map((s) => s.name)).toEqual(["Pera (com casca)"]);
  });
  it("autoFruitSwaps de quem não é fruta é vazio", () => {
    expect(autoFruitSwaps(taco("Frango peito s/ pele (cru)", "150g"))).toEqual([]);
  });
});

describe("equivalentGrams — peso da troca pelo macro principal", () => {
  it("fruta: banana 100 g (carbo) → morango ≈ 350 g; macro de carbo fica igual", () => {
    const morango = taco("Morango");
    const grams = equivalentGrams(banana100, morango)!;
    expect(grams).toBeCloseTo(350, 0);
    expect(grams * itemMacrosPerGram(morango)!.carbs).toBeCloseTo(calcItemMacros(banana100).carbs, 5);
  });
  it("mesmo macro principal para todas as frutas da lista", () => {
    for (const s of autoFruitSwaps(banana100)) {
      const g = equivalentGrams(banana100, s)!;
      expect(g).toBeGreaterThan(0);
      expect(g * itemMacrosPerGram(s)!.carbs).toBeCloseTo(calcItemMacros(banana100).carbs, 5);
    }
  });
  it("proteína troca por proteína (frango → tilápia)", () => {
    const frango = taco("Frango peito s/ pele (cru)", "150g", { rawWeight: 150 });
    const tilapia = taco("Tilápia / St. Peters (crua)");
    expect(dominantMacroOf(frango, "protein")).toBe("protein");
    const g = equivalentGrams(frango, tilapia, "protein")!;
    expect(g * itemMacrosPerGram(tilapia)!.protein).toBeCloseTo(calcItemMacros(frango).protein, 5);
  });
  it("gordura troca por gordura", () => {
    expect(dominantMacroOf(taco("Azeite de oliva extra virgem", "10ml"), "fat")).toBe("fat");
  });
  it("sem cálculo seguro devolve null: troca fora da tabela ou principal sem quantidade", () => {
    expect(equivalentGrams(banana100, { name: "Fruta qualquer", isTaco: false })).toBeNull();
    expect(equivalentGrams(taco("Banana prata (crua)"), taco("Morango"))).toBeNull();
  });
});

describe("swapWeightText — o que o aluno recebe de peso", () => {
  it("peso digitado pelo coach vale (fixo)", () => {
    expect(swapWeightText(banana100, taco("Morango", "300g"))).toBe("300g");
  });
  it("sem peso digitado: equivalente calculado, em gramas", () => {
    expect(swapWeightText(banana100, taco("Morango"))).toMatch(/^35\d(\.\d+)?g$/);
  });
  it("sem como calcular: vazio (nunca inventa)", () => {
    expect(swapWeightText(taco("Banana prata (crua)"), taco("Morango"))).toBe("");
  });
});

describe("opções da refeição", () => {
  const meal: any = {
    name: "Almoço",
    options: [
      { kind: "carb", title: "Opção 1", items: [{ name: "Arroz branco (cru)", baseName: "Arroz branco (cru)" }] },
      { kind: "carb", title: "Opção 2", items: [{ name: "Tapioca (goma hidratada/pronta)", baseName: "Tapioca (goma hidratada/pronta)" }] },
      { kind: "protein", title: "Opção 1", items: [{ name: "Frango peito s/ pele (cru)", baseName: "Frango peito s/ pele (cru)" }] },
      { kind: "protein", title: "Opção 2", items: [{ name: "Ovo de galinha inteiro (cozido)", baseName: "Ovo de galinha inteiro (cozido)" }] },
      { kind: "fat", title: "Opção 1", items: [{ name: "Azeite de oliva extra virgem", baseName: "Azeite de oliva extra virgem" }] },
      { kind: "fat", title: "Opção 2", items: [{ name: "", weight: "" }] }, // vazia: não conta
    ],
  };
  it("conta as opções preenchidas (a maior entre os grupos)", () => {
    expect(mealOptionCount(meal)).toBe(2);
    expect(mealOptionCount({ options: [meal.options[0]] })).toBe(1);
    expect(mealOptionCount({})).toBe(1);
  });
  it("grupo escondido não conta", () => {
    const only = { ...meal, hiddenKinds: ["carb", "protein"], options: meal.options };
    expect(mealOptionCount(only)).toBe(1);
  });
  it("agrupa só as opções com alimento", () => {
    const by = filledOptionsByKind(meal);
    expect(by.carb).toHaveLength(2);
    expect(by.fat).toHaveLength(1);
  });
  it("Opção N = N-ésima de cada grupo; grupo sem ela repete a Opção 1", () => {
    const by = filledOptionsByKind(meal);
    expect(pickOption(by.carb, 1)?.items[0].name).toMatch(/Tapioca/);
    expect(pickOption(by.fat, 1)?.items[0].name).toMatch(/Azeite/);
    expect(pickOption([], 0)).toBeUndefined();
  });
  it("rótulo da opção: alimentos principais de carbo + proteína", () => {
    expect(mealOptionLabel(meal, 0)).toBe("Arroz branco + Frango peito s/ pele");
    expect(mealOptionLabel(meal, 1)).toBe("Tapioca + Ovo de galinha inteiro");
  });
  it("rótulo usa o título do coach quando ele escreveu um", () => {
    const custom = { ...meal, options: [{ ...meal.options[0], title: "Clássico" }, ...meal.options.slice(1)] };
    expect(mealOptionLabel(custom, 0)).toBe("Clássico");
  });
});
