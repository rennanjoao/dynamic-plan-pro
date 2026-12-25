/** Busca de exercício por palavras, em qualquer ordem. */
import { toExerciseKey } from "@/lib/workoutTypes";

export const STOPWORDS = new Set(["com", "de", "da", "do", "das", "dos", "na", "no", "nas", "nos", "em", "a", "o", "as", "os", "e", "para", "pela", "pelo", "ao", "x", "c"]);
const TOKEN_SYNONYMS: Record<string, string> = {
  haltere: "halter", halteres: "halter", halter: "halter", dumbbell: "halter", dumbell: "halter",
  maquinas: "maquina", barras: "barra", cabos: "cabo",
};

export function canonicalToken(t: string): string {
  if (TOKEN_SYNONYMS[t]) return TOKEN_SYNONYMS[t];
  const singular = t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t;
  return TOKEN_SYNONYMS[singular] ?? singular;
}

/** Palavras do nome na ordem, sem acento, preposição ou plural. */
function searchTokens(name: string): string[] {
  return toExerciseKey(String(name ?? "").replace(/[-_/+()]/g, " "))
    .split("_")
    .filter((t) => t && !STOPWORDS.has(t))
    .map(canonicalToken);
}

/**
 * Nota da busca digitada pelo coach: cada palavra pode estar em qualquer ordem
 * ("supino halter" acha "supino reto com halteres"). -1 = não casa.
 */
export function scoreExerciseName(query: string, names: string[]): number {
  const wanted = searchTokens(query);
  const phrase = wanted.join(" ");
  const raw = toExerciseKey(query.trim());
  let best = -1;
  for (const name of names) {
    let score = -1;
    if (!wanted.length) {
      // Só preposição digitada: procura o texto como está.
      if (raw && toExerciseKey(name).includes(raw)) score = 10;
    } else {
      const words = searchTokens(name);
      const hay = words.join(" ");
      if (hay === phrase) score = 100;
      else if (hay.startsWith(phrase)) score = 50;
      else if (hay.includes(phrase)) score = 30;
      else if (wanted.every((t) => hay.includes(t))) {
        score = wanted.every((t) => words.some((w) => w.startsWith(t))) ? 20 : 10;
      }
    }
    best = Math.max(best, score);
  }
  return best;
}
