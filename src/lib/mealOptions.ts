// src/lib/mealOptions.ts
//
// Estrutura das OPÇÕES de uma refeição, sem dependências (usada pelo editor do coach, pela tela do
// aluno e pelo cálculo de macros — por isso não importa nada do resto do app).
//
//  - Cada opção ("Opção 2") é uma refeição completa: a 2ª opção de cada grupo (carbo, proteína,
//    gordura). Grupo sem a opção pedida repete a Opção 1 dele.
//  - O coach pode DIRECIONAR um grupo: "a gordura só aparece na Opção 2". Isso fica na refeição
//    como `optionHiddenKinds: { "0": ["fat"] }` (índice da opção → grupos que NÃO aparecem nela).
//    Sem o campo, tudo aparece em todas as opções (comportamento de sempre).

const text = (v: unknown) => String(v ?? "").trim();

export const OPTION_KINDS = ["carb", "protein", "fat", "veg"] as const;

/** Grupo normalizado ("vegetable" e "salad" são legumes). */
export function normalizeKind(kind: unknown): string {
  const k = String(kind ?? "");
  return k === "vegetable" || k === "salad" ? "veg" : k || "other";
}

export function kindOfOption(o: any): string {
  return normalizeKind(o?.kind);
}

export function isFilledOption(o: any): boolean {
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

/** Grupos que o coach removeu da refeição inteira ("remover" no editor). */
function removedKinds(meal: any): string[] {
  return Array.isArray(meal?.hiddenKinds) ? meal.hiddenKinds.map(String) : [];
}

/** Quantas opções a refeição tem para o aluno escolher (a maior contagem entre os grupos visíveis). */
export function mealOptionCount(meal: any): number {
  const hidden = removedKinds(meal);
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

// ─── Grupo direcionado a algumas opções ────────────────────────────────────────

export type OptionHiddenKinds = Record<string, string[]>;

/** O que o coach direcionou, já limpo (só índices numéricos e nomes de grupo, sem repetição). */
export function optionHiddenKindsOf(meal: any): OptionHiddenKinds {
  const raw = meal?.optionHiddenKinds;
  const out: OptionHiddenKinds = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [idx, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d+$/.test(idx) || !Array.isArray(list)) continue;
    const kinds = Array.from(new Set(list.map(normalizeKind).filter((k) => k !== "other")));
    if (kinds.length) out[idx] = kinds;
  }
  return out;
}

/** Grupos com alimento que existem na refeição (sem os removidos). */
function shownKinds(meal: any): string[] {
  const hidden = removedKinds(meal);
  const by = filledOptionsByKind(meal);
  return OPTION_KINDS.filter((k) => !hidden.includes(k) && (by[k]?.length ?? 0) > 0);
}

/**
 * Grupos que NÃO aparecem na opção `k` por direcionamento do coach.
 * Só vale quando a refeição tem 2+ opções, e nunca esvazia a opção: se o direcionamento tirasse
 * todos os grupos dela, ele é ignorado (o aluno nunca fica com uma refeição vazia).
 */
export function hiddenKindsForOption(meal: any, k: number): string[] {
  const wanted = optionHiddenKindsOf(meal)[String(k)];
  if (!wanted || mealOptionCount(meal) < 2) return [];
  const shown = shownKinds(meal);
  const effective = shown.filter((kind) => wanted.includes(kind));
  return effective.length === 0 || effective.length >= shown.length ? [] : effective;
}

export function isKindHiddenInOption(meal: any, kind: string, k: number): boolean {
  return hiddenKindsForOption(meal, k).includes(normalizeKind(kind));
}

/** O coach ainda pode tirar `kind` da opção `k`? (a opção precisa manter ao menos um grupo). */
export function canHideKindInOption(meal: any, kind: string, k: number): boolean {
  const target = normalizeKind(kind);
  const already = optionHiddenKindsOf(meal)[String(k)] ?? [];
  const remaining = shownKinds(meal).filter((g) => g !== target && !already.includes(g));
  return remaining.length > 0;
}

/**
 * Novo valor de `optionHiddenKinds` depois de mostrar/esconder o grupo `kind` na opção `k`.
 * `undefined` quando não sobra nenhum direcionamento (o campo some do protocolo).
 */
export function withKindInOption(meal: any, kind: string, k: number, visible: boolean): OptionHiddenKinds | undefined {
  const map = optionHiddenKindsOf(meal);
  const key = String(k);
  const cur = new Set(map[key] ?? []);
  if (visible) cur.delete(normalizeKind(kind));
  else cur.add(normalizeKind(kind));
  if (cur.size) map[key] = Array.from(cur);
  else delete map[key];
  return Object.keys(map).length ? map : undefined;
}

/** O grupo tem direcionamento (aparece só em algumas opções)? Usado no selo do editor. */
export function kindOptionsLabel(meal: any, kind: string): string | null {
  const target = normalizeKind(kind);
  const count = mealOptionCount(meal);
  if (count < 2) return null;
  const shown: number[] = [];
  for (let k = 0; k < count; k++) if (!isKindHiddenInOption(meal, target, k)) shown.push(k + 1);
  if (shown.length === count || shown.length === 0) return null;
  return `só na ${shown.map((n) => `Op ${n}`).join(" e ")}`;
}
