// src/lib/mealSwapAdjust.ts
//
// "Trocar por refeição salva": a refeição salva entra no lugar da atual e as quantidades dela são
// recalculadas para chegar na mesma proteína, carbo e gordura que a atual tem.
//
// Como ajusta: cada alimento entra no grupo do macro que ele manda pela tabela (proteína, carbo ou
// gordura), não pela caixa em que foi colocado. Cada grupo é multiplicado por um fator, e os fatores
// escolhidos são os que deixam P/C/G mais perto da meta. A proporção dentro do grupo fica como na
// refeição salva. A unidade escrita pelo coach é mantida (unidade, fatia, colher, ml…).
//
// Fica como está: legumes/verduras, itens quase sem caloria, alimento fora da tabela, quantidade sem
// peso conhecido, macros digitados à mão e opcionais (AGENTS.md: nunca inventar peso de porção).

import {
  calcItemMacros, calcMealMacros, findFoodByName, parseFoodQuantity, type Macros,
} from "@/lib/macroCalc";
import { dominantMacroOf } from "@/lib/foodSwaps";
import { toIndependentMeal } from "@/lib/mealCopy";
import {
  filledOptionsByKind, hiddenKindsForOption, mealOptionCount, OPTION_KINDS, pickOption,
} from "@/lib/mealOptions";

/* eslint-disable @typescript-eslint/no-explicit-any */

type MacroKey = "protein" | "carbs" | "fat";
const KEYS: MacroKey[] = ["protein", "carbs", "fat"];
/** Erro medido em kcal: 1 g de gordura pesa mais que 1 g de proteína ou carbo. */
const KCAL_PER_GRAM: Record<MacroKey, number> = { protein: 4, carbs: 4, fat: 9 };
const MIN_FACTOR = 0.25;
const MAX_FACTOR = 4;
/** Abaixo disso o alimento não muda o resultado (café, tempero, adoçante): fica como está. */
const NEGLIGIBLE_KCAL = 10;

export type KeptReason = "vegetable" | "low_kcal" | "no_table" | "no_quantity" | "manual";

export interface QuantityChange { name: string; from: string; to: string; option: number }
export interface KeptItem { name: string; weight: string; reason: KeptReason; option: number }

export interface SwapResult {
  /** A refeição pronta para entrar no lugar da atual. */
  meal: any;
  /** Totais da refeição atual (o alvo). */
  before: Macros;
  /** Totais de cada opção da refeição nova ([0] = Opção 1). */
  after: Macros[];
  /** false quando não havia o que ajustar (refeição atual sem cálculo ou salva sem alimento calculável). */
  adjusted: boolean;
  changes: QuantityChange[];
  kept: KeptItem[];
  /** Alimentos da refeição atual que o sistema não calcula — o alvo não os inclui. */
  currentUncounted: number;
  /** Trocas de alimento com quantidade fixa que não puderam ser ajustadas. */
  staleSwaps: string[];
}

const text = (v: unknown) => String(v ?? "").trim();
const foodName = (it: any) => text(it?.baseName) || text(it?.name);
const linkedFood = (it: any): any =>
  it?.isTaco === true || it?.isIndustrial === true ? findFoodByName(foodName(it)) : undefined;

/** Peso atual do item, pela mesma regra do cálculo de macros (rawWeight, senão o texto). */
function gramsOf(it: any, food: any): number {
  if (typeof it?.rawWeight === "number" && it.rawWeight > 0) return it.rawWeight;
  return parseFoodQuantity(food, it?.weight).grams;
}

// ─── Arredondamento mantendo a unidade ─────────────────────────────────────────

const roundStep = (value: number, step: number) => Math.max(step, Math.round(value / step) * step);
const gramStep = (g: number) => (g < 20 ? 1 : 5);
const formatNumber = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const LEADING_QUANTITY = /^(\d+\s+\d+\/\d+|\S+)\s+/;

/**
 * Nova quantidade, na mesma unidade do texto original, o mais perto possível de `targetGrams`.
 * Ovo, clara e castanha só inteiros; as demais medidas caseiras aceitam meia.
 */
export function quantityFor(food: any, weight: unknown, targetGrams: number): { weight: string; grams: number; counted: boolean } {
  const original = text(weight);
  const parsed = parseFoodQuantity(food, original);

  if (parsed.isUnit && parsed.grams > 0 && parsed.value > 0) {
    const perUnit = parsed.grams / parsed.value;
    const label = String(parsed.label ?? "").toLowerCase();
    const whole = /^(ovo|clara|castanha)/.test(label)
      || (/^unidade/.test(label) && /^(ovo|castanha)/i.test(String(food?.name ?? "")));
    const count = roundStep(targetGrams / perUnit, whole ? 1 : 0.5);
    const unitWords = (parsed.canonicalText ?? original).replace(LEADING_QUANTITY, "");
    const next = parseFoodQuantity(food, `${formatNumber(count)} ${unitWords}`);
    if (next.grams > 0) {
      return { weight: next.canonicalText ?? `${formatNumber(count)} ${unitWords}`, grams: next.grams, counted: true };
    }
  }

  if ((parsed.unit === "ml" || parsed.unit === "l") && parsed.grams > 0 && parsed.value > 0) {
    const gramsPerMl = parsed.grams / (parsed.value * (parsed.unit === "l" ? 1000 : 1));
    const ml = targetGrams / gramsPerMl;
    const next = `${formatNumber(roundStep(ml, gramStep(ml)))}ml`;
    return { weight: next, grams: parseFoodQuantity(food, next).grams, counted: false };
  }

  const g = roundStep(targetGrams, gramStep(targetGrams));
  return { weight: `${formatNumber(g)}g`, grams: g, counted: false };
}

// ─── Fatores ───────────────────────────────────────────────────────────────────

/** Sistema linear pequeno (até 3x3), eliminação de Gauss com pivô. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r][col]) > Math.abs(m[pivot][col])) pivot = r;
    if (Math.abs(m[pivot][col]) < 1e-9) return null;
    [m[col], m[pivot]] = [m[pivot], m[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r][col] / m[col][col];
      for (let c = col; c <= n; c++) m[r][c] -= f * m[col][c];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/**
 * Fatores entre MIN e MAX que deixam a soma das colunas mais perto da meta (mínimos quadrados em
 * kcal). São no máximo 3 fatores, então testa todas as combinações de "no limite / livre".
 * O peso de 1 para ficar perto de 1x só desempata (dois grupos que entregam o mesmo macro).
 */
function solveFactors(columns: Array<Record<MacroKey, number>>, target: Record<MacroKey, number>): number[] {
  const n = columns.length;
  const cost = (s: number[]) =>
    KEYS.reduce((sum, k) => {
      const diff = columns.reduce((acc, col, j) => acc + col[k] * s[j], 0) - target[k];
      return sum + (diff * KCAL_PER_GRAM[k]) ** 2;
    }, 0) + s.reduce((sum, v) => sum + (v - 1) ** 2, 0);

  let best: number[] = columns.map(() => 1);
  let bestCost = cost(best);

  for (let mask = 0; mask < 3 ** n; mask++) {
    const state = Array.from({ length: n }, (_, j) => Math.floor(mask / 3 ** j) % 3); // 0 livre, 1 mín, 2 máx
    const s: number[] = state.map((st) => (st === 1 ? MIN_FACTOR : st === 2 ? MAX_FACTOR : 0));
    const free = state.map((st, j) => (st === 0 ? j : -1)).filter((j) => j >= 0);
    if (free.length) {
      const a = free.map((i) => free.map((j) =>
        KEYS.reduce((acc, k) => acc + KCAL_PER_GRAM[k] ** 2 * columns[i][k] * columns[j][k], 0) + (i === j ? 1 : 0)));
      const b = free.map((i) =>
        KEYS.reduce((acc, k) => {
          const fixed = columns.reduce((sum, col, j) => sum + col[k] * s[j], 0);
          return acc + KCAL_PER_GRAM[k] ** 2 * columns[i][k] * (target[k] - fixed);
        }, 0) + 1);
      const solved = solveLinear(a, b);
      if (!solved || solved.some((v) => v < MIN_FACTOR || v > MAX_FACTOR)) continue;
      free.forEach((j, idx) => { s[j] = solved[idx]; });
    }
    const c = cost(s);
    if (c < bestCost) { best = s; bestCost = c; }
  }
  return best;
}

interface Adjustable { item: any; food: any; role: MacroKey; grams: number; macros: Macros; option: number }

/** Ajusta os itens em `adjustable` para que, somados a `fixed`, cheguem em `target`. Altera os objetos. */
function applyFactors(adjustable: Adjustable[], target: Macros, fixed: Record<MacroKey, number>): void {
  const run = (list: Adjustable[], base: Record<MacroKey, number>) => {
    const roles = KEYS.filter((r) => list.some((a) => a.role === r));
    if (!roles.length) return new Map<Adjustable, number>();
    const columns = roles.map((r) =>
      list.filter((a) => a.role === r).reduce(
        (col, a) => ({ protein: col.protein + a.macros.protein, carbs: col.carbs + a.macros.carbs, fat: col.fat + a.macros.fat }),
        { protein: 0, carbs: 0, fat: 0 },
      ));
    const factors = solveFactors(columns, {
      protein: target.protein - base.protein, carbs: target.carbs - base.carbs, fat: target.fat - base.fat,
    });
    return new Map(list.map((a) => [a, factors[roles.indexOf(a.role)]]));
  };

  const write = (a: Adjustable, factor: number) => {
    const next = quantityFor(a.food, a.item.weight, a.grams * factor);
    a.item.weight = next.weight;
    a.item.rawWeight = next.grams;
    return next;
  };

  // 1ª passada: todos. O que é contado (ovo, fatia, colher…) arredonda e passa a valer como fixo.
  const first = run(adjustable, fixed);
  const base = { ...fixed };
  const rest: Adjustable[] = [];
  for (const a of adjustable) {
    const next = write({ ...a, item: { ...a.item } }, first.get(a) ?? 1);
    if (!next.counted) { rest.push(a); continue; }
    a.item.weight = next.weight;
    a.item.rawWeight = next.grams;
    const m = calcItemMacros(a.item);
    KEYS.forEach((k) => { base[k] += m[k]; });
  }
  // 2ª passada: o que está em gramas/ml compensa o arredondamento.
  const second = run(rest, base);
  for (const a of rest) write(a, second.get(a) ?? 1);
}

// ─── Troca ─────────────────────────────────────────────────────────────────────

/** Trocas de alimento com quantidade digitada acompanham a mudança do alimento principal. */
function scaleTypedSwaps(item: any, factor: number, stale: string[]): void {
  const swaps: any[] = [
    ...(Array.isArray(item.substitutions) ? item.substitutions : []),
    ...(item.substitution ? [item.substitution] : []),
  ];
  for (const swap of swaps) {
    const typed = text(swap?.weight);
    if (!typed) continue; // automática: o app recalcula a partir do alimento principal
    const food = linkedFood(swap);
    const grams = parseFoodQuantity(food, typed).grams;
    if (!(grams > 0)) { stale.push(foodName(swap)); continue; }
    const next = quantityFor(food, typed, grams * factor);
    swap.weight = next.weight;
    if (swap.rawWeight != null) swap.rawWeight = next.grams;
  }
}

function sumMacros(items: any[]): Macros {
  return items.reduce<Macros>((out, it) => {
    const m = calcItemMacros(it);
    return {
      kcal: out.kcal + m.kcal, protein: out.protein + m.protein, carbs: out.carbs + m.carbs,
      fat: out.fat + m.fat, fiber: out.fiber + m.fiber,
      fiberUnknown: (out.fiberUnknown || 0) + (m.fiberUnknown || 0),
    };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, fiberUnknown: 0 });
}

/** Opções (objetos) que formam a "Opção k+1" como o aluno a vê. */
function optionSet(meal: any, k: number): any[] {
  const removed: string[] = Array.isArray(meal?.hiddenKinds) ? meal.hiddenKinds : [];
  const away = hiddenKindsForOption(meal, k);
  const by = filledOptionsByKind(meal);
  return OPTION_KINDS
    .filter((kind) => !removed.includes(kind) && !away.includes(kind))
    .map((kind) => pickOption(by[kind] ?? [], k))
    .filter(Boolean);
}

/** Alimentos da Opção 1 que têm nome mas não entram na conta. */
function uncountedItems(meal: any): number {
  return optionSet(meal, 0)
    .flatMap((o: any) => o.items ?? [])
    .filter((it: any) => {
      if (!foodName(it) || it.optional === true || calcItemMacros(it).kcal > 0) return false;
      const food = linkedFood(it);
      return !food || !(gramsOf(it, food) > 0); // água e afins (0 kcal, mas calculados) não contam
    })
    .length;
}

/** true quando a refeição salva tem ao menos um alimento. */
export function hasFoods(meal: any): boolean {
  return Object.keys(filledOptionsByKind(meal)).length > 0;
}

export function buildSwappedMeal(current: any, saved: any): SwapResult {
  const meal = toIndependentMeal(saved);
  // O lugar na dieta continua o mesmo: nome, horário, tipo de dia, par treino/descanso e ciclo.
  meal.name = current?.name ?? meal.name ?? "";
  meal.time = current?.time ?? "";
  meal.day_type = current?.day_type ?? "all";
  if (current?.pairId) meal.pairId = current.pairId;
  meal.excludeFromDayTotal = !!current?.excludeFromDayTotal;
  meal.carbCycle = !!current?.carbCycle;
  if (!text(meal.notes)) meal.notes = current?.notes ?? "";

  const before = calcMealMacros(current);
  const canAdjust = before.protein + before.carbs + before.fat >= 1;
  const changes: QuantityChange[] = [];
  const kept: KeptItem[] = [];
  const staleSwaps: string[] = [];
  const solved = new Set<any>();
  let adjusted = false;

  const optionCount = mealOptionCount(meal);
  for (let k = 0; k < optionCount && canAdjust; k++) {
    const set = optionSet(meal, k);
    const fresh = set.filter((o) => !solved.has(o));
    if (!fresh.length) continue;
    fresh.forEach((o) => solved.add(o));

    const adjustable: Adjustable[] = [];
    // Já resolvido numa opção anterior (ex.: a Opção 2 repete o carbo da Opção 1) entra como fixo.
    const fixedItems: any[] = set.filter((o) => !fresh.includes(o)).flatMap((o) => o.items ?? []);

    for (const opt of fresh) {
      for (const item of (opt.items ?? []) as any[]) {
        const name = foodName(item);
        if (!name || item.optional === true) continue;
        const food = linkedFood(item);
        const keep = (reason: KeptReason) => {
          kept.push({ name, weight: text(item.weight), reason, option: k });
          fixedItems.push(item);
        };
        if (!food) { keep(item.manualMacros ? "manual" : "no_table"); continue; }
        const grams = gramsOf(item, food);
        if (!(grams > 0)) { keep("no_quantity"); continue; }
        if (food.group === "veg") { keep("vegetable"); continue; }
        const macros = calcItemMacros(item);
        if (macros.kcal < NEGLIGIBLE_KCAL) { keep("low_kcal"); continue; }
        adjustable.push({ item, food, role: dominantMacroOf(item, opt.kind), grams, macros, option: k });
      }
    }
    if (!adjustable.length) continue;

    const originals = adjustable.map((a) => text(a.item.weight));
    applyFactors(adjustable, before, sumMacros(fixedItems));
    adjusted = true;
    adjustable.forEach((a, i) => {
      const now = gramsOf(a.item, a.food);
      scaleTypedSwaps(a.item, now / a.grams, staleSwaps);
      changes.push({ name: foodName(a.item), from: originals[i] || `${formatNumber(a.grams)}g`, to: a.item.weight, option: k });
    });
  }

  return {
    meal,
    before,
    after: Array.from({ length: optionCount }, (_, k) => sumMacros(optionSet(meal, k).flatMap((o) => o.items ?? []))),
    adjusted,
    changes,
    kept,
    currentUncounted: uncountedItems(current),
    staleSwaps: Array.from(new Set(staleSwaps)),
  };
}
