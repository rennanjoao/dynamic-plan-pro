/**
 * supplementsToday.ts — o que a aluna toma HOJE (faixa "Hoje" em
 * Diretrizes & Suplementação). Decisão do Rennan (18/11): só mostrar, sem check.
 *
 * Regras:
 *  - Item com `weeklyFrequency` preenchido só aparece nos dias marcados
 *    (ex.: manipulado só seg/qua/sex).
 *  - Item sem dias marcados vale todos os dias.
 *  - Itens agrupados em combo aparecem dentro do combo, no horário do combo.
 *  - Ordem do dia: Ao acordar → Manhã → Pré-treino → Intra-treino → Pós-treino →
 *    Tarde → Noite → Antes de dormir → outros horários → sem horário.
 *  - O agendamento do editor (momentos do dia, refeição da dieta, treino) é normalizado:
 *    "Ao acordar (jejum)" = "Ao acordar"; "Outro"/vazio = "Sem horário" (o aluno nunca vê "Outro").
 */

import { resolveSupplementKind, supplementUsageLine } from "@/lib/supplementPurchase";

export interface TodaySupplementItem {
  name: string;
  dose: string;
  mealRef: string;
  /** Apelido do checklist do aluno (só quando preenchido). */
  alias?: string;
  /** "Sublingual • 1 dose" — só para manipulados (prontos/farmácia usam `dose`). */
  usage?: string;
}

export interface TodaySupplementGroup {
  /** Horário (ex.: "Manhã"); "Sem horário" quando o coach não informou. */
  timing: string;
  /** Nome do combo, quando o grupo é um combo. */
  comboName?: string;
  items: TodaySupplementItem[];
}

export const TIMING_ORDER = ["Ao acordar", "Manhã", "Pré-treino", "Intra-treino", "Pós-treino", "Tarde", "Noite", "Antes de dormir"];
export const NO_TIMING = "Sem horário";

/** Rótulo de horário como o aluno vê: sem "(jejum)", e "Outro"/vazio viram "Sem horário". */
export function normalizeTiming(raw: unknown): string {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!t || /^outros?$/i.test(t)) return NO_TIMING;
  return t.replace(/\s*\(jejum\)\s*$/i, "");
}

type AnySupp = {
  name?: unknown; dose?: unknown; timing?: unknown; mealRef?: unknown; weeklyFrequency?: unknown;
  purchaseType?: unknown; pharmaceuticalForm?: unknown; posology?: unknown; studentAlias?: unknown;
};
type AnyCombo = { name?: unknown; timing?: unknown; supplementIndexes?: unknown };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function takesToday(s: AnySupp, dayKey: string): boolean {
  const days = Array.isArray(s.weeklyFrequency) ? s.weeklyFrequency.map(String) : [];
  return days.length === 0 || days.includes(dayKey);
}

export function timingRank(t: string): number {
  const i = TIMING_ORDER.indexOf(t);
  if (i >= 0) return i;
  return t === NO_TIMING ? 1000 : 500;
}

export function supplementsForToday(
  supplements: AnySupp[] | null | undefined,
  combos: AnyCombo[] | null | undefined,
  dayKey: string,
): TodaySupplementGroup[] {
  const list = Array.isArray(supplements) ? supplements : [];
  const comboList = Array.isArray(combos) ? combos : [];
  const toItem = (s: AnySupp): TodaySupplementItem => {
    const alias = str(s.studentAlias);
    const usage = resolveSupplementKind(s) === "manipulacao" ? supplementUsageLine(s) : "";
    return {
      name: str(s.name), dose: str(s.dose), mealRef: str(s.mealRef),
      ...(alias ? { alias } : {}),
      ...(usage ? { usage } : {}),
    };
  };

  const bound = new Set<number>();
  const groups: TodaySupplementGroup[] = [];

  comboList.forEach((c) => {
    const idx = Array.isArray(c.supplementIndexes) ? c.supplementIndexes.filter((n): n is number => typeof n === "number") : [];
    idx.forEach((i) => bound.add(i));
    const items = idx
      .map((i) => list[i])
      .filter((s): s is AnySupp => !!s && !!str(s.name) && takesToday(s, dayKey))
      .map(toItem);
    if (items.length) groups.push({ timing: normalizeTiming(c.timing), comboName: str(c.name) || undefined, items });
  });

  const byTiming = new Map<string, TodaySupplementItem[]>();
  list.forEach((s, i) => {
    if (bound.has(i) || !s || !str(s.name) || !takesToday(s, dayKey)) return;
    const t = normalizeTiming(s.timing);
    byTiming.set(t, [...(byTiming.get(t) ?? []), toItem(s)]);
  });
  byTiming.forEach((items, timing) => groups.push({ timing, items }));

  return groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => timingRank(a.g.timing) - timingRank(b.g.timing) || a.g.timing.localeCompare(b.g.timing) || a.i - b.i)
    .map(({ g }) => g);
}
