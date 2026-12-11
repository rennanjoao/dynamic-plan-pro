/**
 * Sinalização de esforço por exercício (`exercise.flag`).
 *
 * O coach escolhe, pelo menu ⋯ do exercício, UMA sinalização pronta (ex.: "Última série
 * até a falha"). O aluno vê um selo curto com uma frase simples e, na série em que a
 * sinalização vale, um lembrete no Modo Treino. Sem sinalização, nada aparece.
 *
 * Módulo sem dependências (importado pelo schema do protocolo): textos e regras ficam
 * aqui, num lugar só, para o editor do coach e as telas do aluno nunca divergirem.
 * A observação em texto livre continua sendo `exercise.notes` ("+ obs").
 */

export const EXERCISE_FLAGS = ["failure_last", "failure_all", "stop_before_failure"] as const;
export type ExerciseFlag = (typeof EXERCISE_FLAGS)[number];

export interface ExerciseFlagInfo {
  /** Nome curto: selo do aluno e item do menu do coach. */
  label: string;
  /** Explicação em linguagem simples (vale para quem nunca ouviu "falha"). */
  help: string;
  /** Lembrete na hora da série em que a sinalização vale. */
  reminder: string;
  /** Em quais séries o lembrete aparece. */
  appliesTo: "last" | "all";
  /** "push" = ir até o limite; "hold" = segurar antes do limite (muda só a cor). */
  tone: "push" | "hold";
}

export const EXERCISE_FLAG_INFO: Record<ExerciseFlag, ExerciseFlagInfo> = {
  failure_last: {
    label: "Última série até a falha",
    help: "Nas séries anteriores, siga as repetições indicadas. Na última, continue até não conseguir fazer mais nenhuma repetição bem feita. Se a técnica piorar, pare.",
    reminder: "Última série: vá até a falha. Faça até não conseguir mais nenhuma repetição bem feita. Se a técnica piorar, pare.",
    appliesTo: "last",
    tone: "push",
  },
  failure_all: {
    label: "Todas as séries até a falha",
    help: "Em todas as séries, continue até não conseguir fazer mais nenhuma repetição bem feita. Se a técnica piorar, pare.",
    reminder: "Vá até a falha nesta série: faça até não conseguir mais nenhuma repetição bem feita. Se a técnica piorar, pare.",
    appliesTo: "all",
    tone: "push",
  },
  stop_before_failure: {
    label: "Pare antes da falha",
    help: "Termine cada série ainda com 1 ou 2 repetições sobrando. Não vá até o limite.",
    reminder: "Pare antes da falha: termine esta série com 1 ou 2 repetições sobrando.",
    appliesTo: "all",
    tone: "hold",
  },
};

/** Valor salvo → sinalização válida (qualquer outra coisa vira "sem sinalização"). */
export function normalizeExerciseFlag(value: unknown): ExerciseFlag | undefined {
  return typeof value === "string" && (EXERCISE_FLAGS as readonly string[]).includes(value)
    ? (value as ExerciseFlag)
    : undefined;
}

/** Informações da sinalização do exercício (ou null quando não tem). */
export function flagInfoOf(exercise: { flag?: unknown } | null | undefined): (ExerciseFlagInfo & { flag: ExerciseFlag }) | null {
  const flag = normalizeExerciseFlag(exercise?.flag);
  return flag ? { flag, ...EXERCISE_FLAG_INFO[flag] } : null;
}

/**
 * O lembrete vale para a série `setIndex` (começa em 0) de um exercício com `totalSets` séries?
 * "Última série" = a de maior posição; com 1 série só, ela é a última.
 */
export function flagAppliesToSet(flag: ExerciseFlag | undefined, setIndex: number, totalSets: number): boolean {
  if (!flag) return false;
  if (EXERCISE_FLAG_INFO[flag].appliesTo === "all") return true;
  return setIndex >= Math.max(totalSets, 1) - 1;
}
