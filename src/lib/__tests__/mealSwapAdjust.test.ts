// "Trocar por refeição salva": as quantidades da salva são ajustadas aos macros da atual.
import { describe, it, expect } from "vitest";
import { buildSwappedMeal, hasFoods } from "@/lib/mealSwapAdjust";
import { calcMealMacros } from "@/lib/macroCalc";

/* eslint-disable @typescript-eslint/no-explicit-any */
const food = (name: string, weight: string, extra: object = {}) => ({ name, baseName: name, weight, isTaco: true, ...extra });
const opt = (kind: string, items: any[], title = "Opção 1") => ({ kind, title, notes: "", items });

const ARROZ = "Arroz branco (cru)";
const FRANGO = "Frango peito s/ pele (grelhado)";
const AZEITE = "Azeite de oliva extra virgem";
const OVO = "Ovo de galinha inteiro (cru)";

const current = () => ({
  __id: "atual", name: "Almoço", time: "12:30", notes: "sem pressa",
  day_type: "training", pairId: "par-1", excludeFromDayTotal: false, carbCycle: true,
  options: [opt("carb", [food(ARROZ, "80g")]), opt("protein", [food(FRANGO, "150g")]), opt("fat", [food(AZEITE, "10g")])],
});

const quantities = (meal: any) => meal.options.flatMap((o: any) => o.items.map((i: any) => i.weight));

describe("buildSwappedMeal", () => {
  it("mesmos alimentos em outras quantidades voltam exatamente às quantidades atuais", () => {
    const saved = {
      name: "Salva",
      options: [opt("carb", [food(ARROZ, "40g")]), opt("protein", [food(FRANGO, "300g")]), opt("fat", [food(AZEITE, "5g")])],
    };
    const r = buildSwappedMeal(current(), saved);
    expect(quantities(r.meal)).toEqual(["80g", "150g", "10g"]);
    expect(r.adjusted).toBe(true);
    expect(r.changes.map((c) => `${c.from}>${c.to}`)).toEqual(["40g>80g", "300g>150g", "5g>10g"]);
  });

  it("com outros alimentos, chega perto da proteína, do carbo e da gordura da atual", () => {
    const saved = {
      options: [
        opt("carb", [food("Batata doce (crua)", "100g"), food("Feijão carioca (cru)", "30g")]),
        opt("protein", [food("Patinho (cru)", "100g")]),
        opt("fat", [food(AZEITE, "5g")]),
      ],
    };
    const r = buildSwappedMeal(current(), saved);
    expect(Math.abs(r.after[0].protein - r.before.protein)).toBeLessThanOrEqual(2);
    expect(Math.abs(r.after[0].carbs - r.before.carbs)).toBeLessThanOrEqual(3);
    expect(Math.abs(r.after[0].fat - r.before.fat)).toBeLessThanOrEqual(2);
    // O total do card (calcMealMacros) é o mesmo mostrado na prévia.
    expect(calcMealMacros(r.meal).protein).toBeCloseTo(r.after[0].protein, 5);
  });

  it("fica no lugar da atual: nome, horário, tipo de dia, par e ciclo; não altera os originais", () => {
    const now = current();
    const saved = { name: "Jantar salvo", time: "20:00", day_type: "rest", options: [opt("protein", [food(FRANGO, "100g")])] };
    const before = JSON.stringify([now, saved]);
    const r = buildSwappedMeal(now, saved);
    expect(r.meal).toMatchObject({ name: "Almoço", time: "12:30", day_type: "training", pairId: "par-1", carbCycle: true, notes: "sem pressa" });
    expect(r.meal.__id).not.toBe("atual");
    expect(JSON.stringify([now, saved])).toBe(before);
  });

  it("a observação da refeição salva vale mais que a da atual", () => {
    const r = buildSwappedMeal(current(), { notes: "bater no liquidificador", options: [opt("protein", [food(FRANGO, "100g")])] });
    expect(r.meal.notes).toBe("bater no liquidificador");
  });

  it("mantém a unidade escrita: ovo continua em unidades inteiras e o azeite em ml", () => {
    const saved = {
      options: [
        opt("carb", [food(ARROZ, "80g")]),
        opt("protein", [food(OVO, "2 unidades")]),
        opt("fat", [food(AZEITE, "20ml")]),
      ],
    };
    const r = buildSwappedMeal(current(), saved);
    const [, ovo, azeite] = quantities(r.meal);
    expect(ovo).toMatch(/^\d+ unidades?$/);
    expect(azeite).toMatch(/^\d+ml$/);
    const item = r.meal.options[1].items[0];
    expect(item.rawWeight).toBe(Number(ovo.split(" ")[0]) * 50);
  });

  it("não mexe em legume, em alimento fora da tabela nem em item sem peso", () => {
    const saved = {
      options: [
        opt("carb", [food(ARROZ, "40g"), food("Brócolis (cozido/vapor)", "100g"), { name: "Salada à vontade", weight: "" }, food("Batata doce (crua)", "")]),
        opt("protein", [food(FRANGO, "100g")]),
      ],
    };
    const r = buildSwappedMeal(current(), saved);
    expect(quantities(r.meal).slice(1, 4)).toEqual(["100g", "", ""]);
    expect(r.kept.map((k) => k.reason)).toEqual(["vegetable", "no_table", "no_quantity"]);
  });

  it("a Opção 2 também é ajustada, repetindo o que não tem segunda opção", () => {
    const saved = {
      options: [
        opt("carb", [food(ARROZ, "40g")]),
        opt("protein", [food(FRANGO, "300g")]),
        opt("protein", [food("Patinho (cru)", "50g")], "Opção 2"),
        opt("fat", [food(AZEITE, "5g")]),
      ],
    };
    const r = buildSwappedMeal(current(), saved);
    expect(r.after).toHaveLength(2);
    expect(Math.abs(r.after[1].protein - r.before.protein)).toBeLessThanOrEqual(8);
    expect(r.meal.options[2].items[0].weight).not.toBe("50g");
    // O carbo compartilhado fica como foi calculado para a Opção 1.
    expect(r.changes.filter((c) => c.name === ARROZ)).toHaveLength(1);
  });

  it("troca de alimento com quantidade digitada acompanha o alimento principal", () => {
    const saved = {
      options: [
        opt("carb", [food(ARROZ, "40g", { substitutions: [food("Batata doce (crua)", "100g"), { name: "Cuscuz", weight: "" }] })]),
        opt("protein", [food(FRANGO, "150g")]),
        opt("fat", [food(AZEITE, "10g")]),
      ],
    };
    const r = buildSwappedMeal(current(), saved);
    const [arroz] = r.meal.options[0].items;
    expect(arroz.weight).toBe("80g");
    expect(arroz.substitutions.map((s: any) => s.weight)).toEqual(["200g", ""]);
  });

  it("refeição atual sem cálculo: a salva entra com as quantidades dela", () => {
    const empty = { name: "Ceia", options: [opt("protein", [{ name: "", weight: "" }])] };
    const r = buildSwappedMeal(empty, { options: [opt("protein", [food(FRANGO, "100g")])] });
    expect(r.adjusted).toBe(false);
    expect(quantities(r.meal)).toEqual(["100g"]);
  });

  it("avisa quantos alimentos da atual ficaram fora da conta", () => {
    const now = current();
    now.options[0].items.push({ name: "Molho da casa", weight: "1 colher" } as any);
    const r = buildSwappedMeal(now, { options: [opt("protein", [food(FRANGO, "100g")])] });
    expect(r.currentUncounted).toBe(1);
  });

  it("hasFoods distingue modelo vazio", () => {
    expect(hasFoods({ options: [opt("carb", [{ name: "", weight: "" }])] })).toBe(false);
    expect(hasFoods(current())).toBe(true);
  });

  it("grupo que o coach removeu da refeição não soma nos totais (o aluno não vê)", () => {
    const all = calcMealMacros(current());
    const semGordura = calcMealMacros({ ...current(), hiddenKinds: ["fat"] });
    expect(all.fat - semGordura.fat).toBeCloseTo(10, 5);
    expect(semGordura.protein).toBeCloseTo(all.protein, 5);
  });
});
