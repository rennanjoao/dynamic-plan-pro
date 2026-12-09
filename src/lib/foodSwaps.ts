// src/lib/foodSwaps.ts
//
// Regras da dieta que o ALUNO vê (nada aqui grava no payload):
//  - Gramas redondas: o aluno lê 110, 115, 120 — nunca 123 ou 114. Os macros continuam exatos.
//  - Trocas por alimento: cada alimento pode ter várias trocas. O peso equivalente é calculado na
//    hora pelo macro principal do grupo (carbo para carbo/fruta, proteína para proteína, gordura
//    para gordura), a menos que o coach digite um valor fixo. Frutas da lista pronta ganham as
//    outras frutas como troca automática.
//  - Opção da refeição: "Opção 2" é a 2ª opção de cada grupo (carbo, proteína, gordura). Grupo sem
//    a opção pedida repete a Opção 1 dele.

import { calcItemMacros, findFoodByName, itemMacrosPerGram, tacoGroupToKind } from "@/lib/macroCalc";
import { isDefaultOptionTitle } from "@/lib/dietEditorView";

type Kind = "carb" | "protein" | "fat";

const text = (v: unknown) => String(v ?? "").trim();

// ─── Gramas redondas ───────────────────────────────────────────────────────────

export { roundGramsForStudent } from "@/lib/studentRounding";

// ─── Trocas ────────────────────────────────────────────────────────────────────

export interface SwapEntry {
  name: string;
  baseName?: string;
  weight?: string;
  rawWeight?: number;
  cookFactor?: number;
  isTaco?: boolean;
  isIndustrial?: boolean;
  /** Troca gerada pela lista de frutas (não está gravada no payload). */
  auto?: boolean;
}

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Lista de frutas pronta: ao prescrever uma delas, as outras viram troca automática.
 * Os nomes são os da tabela (resolvem em findFoodByName) — a primeira palavra identifica a fruta.
 */
export const FRUIT_SWAP_POOL: ReadonlyArray<{ key: string; name: string }> = [
  { key: "banana", name: "Banana prata (crua)" },
  { key: "morango", name: "Morango" },
  { key: "mamao", name: "Mamão papaia" },
  { key: "manga", name: "Manga palmer / tommy" },
  { key: "pera", name: "Pera (com casca)" },
  { key: "melancia", name: "Melancia" },
  { key: "abacaxi", name: "Abacaxi" },
];

/** Qual fruta da lista é este alimento? (primeira palavra: "Laranja pera" NÃO é pera). */
export function fruitKeyOf(itemOrName: unknown): string | null {
  const name = typeof itemOrName === "string"
    ? itemOrName
    : text((itemOrName as any)?.baseName) || text((itemOrName as any)?.name);
  if (!name) return null;
  const food = findFoodByName(name);
  if (!food || (food as any).group !== "fruit") return null;
  const first = stripAccents(name).split(/[^a-z]+/).find(Boolean) ?? "";
  return FRUIT_SWAP_POOL.some((f) => f.key === first) ? first : null;
}

/** Trocas automáticas de uma fruta: todas as outras frutas da lista. */
export function autoFruitSwaps(item: unknown): SwapEntry[] {
  const k = fruitKeyOf(item);
  if (!k) return [];
  return FRUIT_SWAP_POOL.filter((f) => f.key !== k).map((f) => ({
    name: f.name, baseName: f.name, isTaco: true, cookFactor: 1, weight: "", auto: true,
  }));
}

/**
 * Trocas de um alimento, na ordem em que o aluno vê:
 *  1. `substitutions` (lista do coach) — se existe, é exatamente ela (vazia = sem troca);
 *  2. senão a `substitution` antiga (1 troca, peso fixo) + as frutas automáticas, quando for fruta.
 */
export function getItemSwaps(item: any): { list: SwapEntry[]; auto: boolean; explicit: boolean } {
  if (Array.isArray(item?.substitutions)) {
    // Lista do coach: só entradas com nome; e nunca a própria fruta do alimento (banana → banana).
    const own = fruitKeyOf(item);
    const list = (item.substitutions as SwapEntry[]).filter(
      (s) => (text(s?.baseName) || text(s?.name)) && !(own && fruitKeyOf(s) === own),
    );
    return { list, auto: false, explicit: true };
  }
  const legacy: SwapEntry[] = item?.substitution && (text(item.substitution.baseName) || text(item.substitution.name))
    ? [item.substitution as SwapEntry]
    : [];
  const autos = autoFruitSwaps(item).filter(
    (a) => !legacy.some((l) => fruitKeyOf(l) === fruitKeyOf(a)),
  );
  return { list: [...legacy, ...autos], auto: autos.length > 0, explicit: false };
}

/** Macro que "manda" na equivalência: carbo p/ carbo e fruta, proteína p/ proteína e laticínio, gordura p/ gordura. */
export function dominantMacroOf(mainItem: any, fallbackKind: Kind = "carb"): "carbs" | "protein" | "fat" {
  const food: any = findFoodByName(text(mainItem?.baseName) || text(mainItem?.name));
  const kind: Kind = food?.group ? tacoGroupToKind(food.group) : fallbackKind;
  return kind === "protein" ? "protein" : kind === "fat" ? "fat" : "carbs";
}

/**
 * Gramas da troca que entregam o MESMO macro principal do alimento prescrito.
 * Null quando não dá para calcular com segurança (alimento sem tabela, macro zerado).
 */
export function equivalentGrams(mainItem: any, swap: SwapEntry, fallbackKind: Kind = "carb"): number | null {
  if (!swap || !(swap.isTaco === true || swap.isIndustrial === true)) return null;
  const per = itemMacrosPerGram(swap);
  if (!per) return null;
  const key = dominantMacroOf(mainItem, fallbackKind);
  const target = calcItemMacros(mainItem)[key];
  const perG = per[key];
  if (!(target > 0) || !(perG > 0)) return null;
  const grams = target / perG;
  return Number.isFinite(grams) && grams > 0 ? grams : null;
}

/** Texto de peso (cru, como o coach digitaria) de uma troca: valor fixo do coach ou equivalente calculado. */
export function swapWeightText(mainItem: any, swap: SwapEntry, fallbackKind: Kind = "carb"): string {
  const typed = text(swap?.weight);
  if (typed) return typed;
  const eq = equivalentGrams(mainItem, swap, fallbackKind);
  return eq ? `${Math.round(eq * 100) / 100}g` : "";
}

// ─── Opção da refeição ─────────────────────────────────────────────────────────

const OPTION_KINDS = ["carb", "protein", "fat", "veg"] as const;

function kindOfOption(o: any): string {
  const k = o?.kind;
  return k === "vegetable" || k === "salad" ? "veg" : (k || "other");
}

function isFilledOption(o: any): boolean {
  return Array.isArray(o?.items) && o.items.some((it: any) => text(it?.baseName) || text(it?.name));
}

/** Opções com alimento, agrupadas por grupo (carbo, proteína, gordura, legumes). */
export function filledOptionsByKind(meal: any): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  const all: any[] = Array.isArray(meal?.options) ? meal.options : [];
  for (const o of all) {
    if (!isFilledOption(o)) continue;
    const k = kindOfOption(o);
    (out[k] ||= []).push(o);
  }
  return out;
}

/** Quantas opções a refeição tem para o aluno escolher (a maior contagem entre os grupos visíveis). */
export function mealOptionCount(meal: any): number {
  const hidden: string[] = Array.isArray(meal?.hiddenKinds) ? meal.hiddenKinds : [];
  const by = filledOptionsByKind(meal);
  let n = 1;
  for (const k of OPTION_KINDS) {
    if (hidden.includes(k)) continue;
    n = Math.max(n, by[k]?.length ?? 0);
  }
  return n;
}

/** A opção `k` de um grupo; se o grupo não tem tantas, repete a primeira. */
export function pickOption<T>(list: T[], k: number): T | undefined {
  return list[k] ?? list[0];
}

function shortFoodName(raw: string): string {
  const base = text(raw).replace(/\(.*?\)/g, "").split(",")[0].replace(/\s+/g, " ").trim();
  if (base.length <= 26) return base;
  const cut = base.slice(0, 26);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > 10 ? cut.slice(0, sp) : cut).trim()}…`;
}

/**
 * Rótulo curto da opção `k`: o título do coach (se não for o padrão "Opção 1") ou os alimentos
 * principais, "Arroz branco + Frango peito".
 */
export function mealOptionLabel(meal: any, k: number): string {
  const hidden: string[] = Array.isArray(meal?.hiddenKinds) ? meal.hiddenKinds : [];
  const by = filledOptionsByKind(meal);
  const parts: string[] = [];
  for (const kind of ["carb", "protein", "fat"] as const) {
    if (hidden.includes(kind)) continue;
    const opt: any = pickOption(by[kind] ?? [], k);
    if (!opt) continue;
    if (!isDefaultOptionTitle(opt.title)) return text(opt.title);
    const first = (opt.items as any[]).find((it) => text(it?.baseName) || text(it?.name));
    if (first && parts.length < 2) parts.push(shortFoodName(text(first.baseName) || text(first.name)));
  }
  return parts.join(" + ");
}
