/**
 * "Senti dor" durante o treino. O aviso vai para o sino do treinador na hora e
 * fica anotado no treino; a triagem do check-in lê os dois pelo mesmo formato.
 */
export const PAIN_CONTEXT = "Dor";

export const PAIN_REGIONS = [
  "Joelho", "Lombar", "Ombro", "Quadril", "Cotovelo", "Punho", "Pescoço", "Tornozelo", "Outro lugar",
] as const;

export type PainLevel = "leve" | "forte";

export interface PainReport {
  exercise: string;
  region: string;
  level: PainLevel;
}

export function painLine(p: PainReport): string {
  return `Dor em ${p.exercise.replace(/[\n:]+/g, " ").trim()}: ${p.region.toLowerCase()} (${p.level}).`;
}

const PAIN_LINE = /Dor em ([^\n:]+): ([^()\n]+?) \((leve|forte)\)\./g;

/** Separa os avisos de dor do restante do texto. */
export function parsePainLines(text: string): { pain: PainReport[]; rest: string } {
  const pain = [...text.matchAll(PAIN_LINE)].map((m) => ({ exercise: m[1], region: m[2], level: m[3] as PainLevel }));
  return { pain, rest: text.replace(PAIN_LINE, "").replace(/\n{2,}/g, "\n").trim() };
}

/** Anotação do treino: a dor primeiro, para nunca ser cortada pelo limite. */
export function sessionNote(pain: PainReport[], note: string, max = 500): string | undefined {
  const text = [...pain.map(painLine), note.trim()].filter(Boolean).join("\n").slice(0, max);
  return text || undefined;
}
