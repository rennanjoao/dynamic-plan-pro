/**
 * Sinalização de esforço por exercício (`exercise.flag` + `exercise.flagScope`), na escala RIR.
 *
 * RIR = repetições na reserva: quantas repetições bem feitas ainda sobrariam no fim da série.
 * O coach escolhe, pelo menu ⋯ do exercício, UM nível (RIR 2, RIR 1 ou RIR 0) e em quais séries ele
 * vale (padrão: RIR 0 só na última série; RIR 1 e RIR 2 em todas). A aluna vê um selo colorido com
 * uma frase simples e, na série em que vale, um lembrete no Modo Treino. Sem sinalização, nada aparece.
 *
 * Módulo sem dependências (importado pelo schema do protocolo): textos, cores (`tone`) e regras ficam
 * aqui, num lugar só, para o editor do coach e as telas da aluna nunca divergirem.
 * A observação em texto livre continua sendo `exercise.notes` ("+ obs").
 */

/** Do mais confortável ao limite: RIR 2 (verde), RIR 1 (laranja), RIR 0 (vermelho). */
export const EXERCISE_FLAGS = ["rir2", "rir1", "rir0"] as const;
export type ExerciseFlag = (typeof EXERCISE_FLAGS)[number];

export const EXERCISE_FLAG_SCOPES = ["last", "all"] as const;
export type ExerciseFlagScope = (typeof EXERCISE_FLAG_SCOPES)[number];

export type ExerciseFlagTone = "green" | "orange" | "red";

export interface ExerciseFlagInfo {
  /** "RIR 2" — o selo. */
  badge: string;
  /** "Confortável-pesado" — o nome do nível. */
  name: string;
  /** "RIR 2 · Confortável-pesado" — selo + nome, para listas e botões. */
  label: string;
  /** Uma linha para o coach, na escolha do nível. */
  summary: string;
  /** Explicação para a aluna (texto do coach, em linguagem simples). */
  detail: string;
  /** Lembrete curto na hora da série em que vale. */
  reminder: string;
  /** Cor do nível (a tela decide as classes). */
  tone: ExerciseFlagTone;
}

export const EXERCISE_FLAG_INFO: Record<ExerciseFlag, ExerciseFlagInfo> = {
  rir2: {
    badge: "RIR 2",
    name: "Confortável-pesado",
    label: "RIR 2 · Confortável-pesado",
    summary: "Termina com 2 repetições sobrando.",
    detail:
      "Você termina a série sentindo que ainda conseguiria fazer 2 repetições bem feitas. Ótimo para focar na postura e na técnica.",
    reminder: "Termine sentindo que ainda conseguiria fazer 2 repetições bem feitas.",
    tone: "green",
  },
  rir1: {
    badge: "RIR 1",
    name: "Quase no limite",
    label: "RIR 1 · Quase no limite",
    summary: "Termina com 1 repetição sobrando.",
    detail:
      "Você termina a série sabendo que só sairia mais 1 repetição limpa. O peso já sobe bem devagar, mas sem roubar o movimento.",
    reminder: "Termine sabendo que só sairia mais 1 repetição limpa, sem roubar o movimento.",
    tone: "orange",
  },
  rir0: {
    badge: "RIR 0",
    name: "Falha muscular",
    label: "RIR 0 · Falha muscular",
    summary: "Vai até o limite: o peso não sobe mais.",
    detail: "Você vai até o limite máximo, onde o peso não sobe mais com boa técnica.",
    reminder: "Vá até o limite máximo, onde o peso não sobe mais com boa técnica.",
    tone: "red",
  },
};

/** O que é RIR, em uma frase (aparece junto da sinalização, para quem nunca ouviu o termo). */
export const RIR_DEFINITION = "RIR é quantas repetições bem feitas ainda sobrariam no fim da série.";

export const EXERCISE_FLAG_SCOPE_LABEL: Record<ExerciseFlagScope, { coach: string; student: string; lead: string }> = {
  last: { coach: "Última série", student: "Só na última série", lead: "Última série" },
  all: { coach: "Todas as séries", student: "Em todas as séries", lead: "Esta série" },
};

/** Valor salvo → nível válido (qualquer outra coisa vira "sem sinalização"). */
export function normalizeExerciseFlag(value: unknown): ExerciseFlag | undefined {
  return typeof value === "string" && (EXERCISE_FLAGS as readonly string[]).includes(value)
    ? (value as ExerciseFlag)
    : undefined;
}

function normalizeScope(value: unknown): ExerciseFlagScope | undefined {
  return typeof value === "string" && (EXERCISE_FLAG_SCOPES as readonly string[]).includes(value)
    ? (value as ExerciseFlagScope)
    : undefined;
}

/**
 * Em quais séries a sinalização vale. Escolha do coach; sem escolha, o padrão mais seguro:
 * falha (RIR 0) só na última série, RIR 1 e RIR 2 em todas.
 */
export function effectiveFlagScope(flag: ExerciseFlag, scope?: unknown): ExerciseFlagScope {
  return normalizeScope(scope) ?? (flag === "rir0" ? "last" : "all");
}

export type ExerciseFlagView = ExerciseFlagInfo & {
  flag: ExerciseFlag;
  scope: ExerciseFlagScope;
  /** "RIR 0 · Falha muscular · última série" — uma linha para avisos e exportação. */
  summaryLine: string;
};

/** Tudo da sinalização do exercício (nível, séries em que vale, textos), ou null sem sinalização. */
export function flagInfoOf(exercise: { flag?: unknown; flagScope?: unknown } | null | undefined): ExerciseFlagView | null {
  const flag = normalizeExerciseFlag(exercise?.flag);
  if (!flag) return null;
  const scope = effectiveFlagScope(flag, exercise?.flagScope);
  const info = EXERCISE_FLAG_INFO[flag];
  return { flag, scope, ...info, summaryLine: `${info.label} · ${EXERCISE_FLAG_SCOPE_LABEL[scope].coach.toLowerCase()}` };
}

/**
 * O lembrete vale para a série `setIndex` (começa em 0) de um exercício com `totalSets` séries?
 * "Última série" = a de maior posição; com 1 série só, ela é a última.
 */
export function flagAppliesToSet(
  exercise: { flag?: unknown; flagScope?: unknown } | null | undefined,
  setIndex: number,
  totalSets: number,
): boolean {
  const info = flagInfoOf(exercise);
  if (!info) return false;
  if (info.scope === "all") return true;
  return setIndex >= Math.max(totalSets, 1) - 1;
}
