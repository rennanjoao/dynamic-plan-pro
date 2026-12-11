/**
 * rxPresets.ts — atalhos e leitura dos campos de prescrição no construtor.
 *
 * O coach digita do jeito dele ("4x10-12", "60", "2120") e o sistema traduz
 * para o formato que o resto do app lê (tempo do treino, cronômetro de
 * descanso do Modo Treino, periodização). Os atalhos aparecem só quando o
 * campo recebe foco — a tela continua limpa.
 */
import { CADENCE_PROFILE_LIST } from "@/lib/cadence";

export type RxKey = "sets" | "reps" | "cadence" | "rest";
export type RxPatch = Partial<Record<RxKey, string>>;

export interface RxPreset {
  label: string;
  patch: RxPatch;
  /** Nome da opção padrão (ex.: "Força"); só nas cadências padronizadas. */
  name?: string;
  /** Observação curta que a aluna vê embaixo (ex.: "Movimento mais lento"). */
  hint?: string;
}

/** Séries × repetições (preenchem os dois campos de uma vez). */
export const SETS_REPS_PRESETS: RxPreset[] = [
  { label: "4×8", patch: { sets: "4", reps: "8" } },
  { label: "4×10-12", patch: { sets: "4", reps: "10-12" } },
  { label: "4×15-17", patch: { sets: "4", reps: "15-17" } },
  { label: "3×8", patch: { sets: "3", reps: "8" } },
  { label: "3×10-12", patch: { sets: "3", reps: "10-12" } },
];
/**
 * Cadência: as três padrão da periodização (Força 2010, Moderada/Técnica 3110, Metabólica 1010), com a
 * observação que a aluna vê embaixo, e depois os atalhos de sempre. Textos: src/lib/cadence.ts.
 */
export const CADENCE_PRESETS: RxPreset[] = [
  ...CADENCE_PROFILE_LIST.map((p) => ({ label: p.code, patch: { cadence: p.code }, name: p.name, hint: p.note })),
  { label: "2120", patch: { cadence: "2120" } },
  { label: "2121", patch: { cadence: "2121" } },
  { label: "3131", patch: { cadence: "3131" } },
];
export const REST_PRESETS: RxPreset[] = [
  { label: "60s", patch: { rest: "60s" } },
  { label: "50s", patch: { rest: "50s" } },
  { label: "35s", patch: { rest: "35s" } },
];

export const RX_PRESETS: Record<RxKey, RxPreset[]> = {
  sets: SETS_REPS_PRESETS,
  reps: SETS_REPS_PRESETS,
  cadence: CADENCE_PRESETS,
  rest: REST_PRESETS,
};

/** Exemplo cinza de cada campo (sem "S1", sem texto que confunda). */
export const RX_EXAMPLE: Record<RxKey, string> = { sets: "4", reps: "10-12", cadence: "2120", rest: "60s" };

const SETS_X_REPS = /^\s*(\d{1,2})\s*[x×*]\s*(\d{1,3}(?:\s*(?:-|a|–)\s*\d{1,3})?)\s*$/i;

/**
 * Lê o que o coach digitou ao sair do campo e devolve o que gravar.
 * - "4x10-12" (em Séries ou Reps) → séries 4 e reps 10-12;
 * - "10 a 12" → "10-12";
 * - descanso só com número ("60") → "60s"; "1,5" → "1,5 min";
 * - cadência: só os dígitos ("2-1-2-0" → "2120").
 * Retorna null quando não há nada a trocar.
 */
export function parseRxInput(field: RxKey, raw: string): RxPatch | null {
  const v = String(raw ?? "").trim();
  if (!v) return null;
  if (field === "sets" || field === "reps") {
    const m = v.match(SETS_X_REPS);
    if (m) return { sets: m[1], reps: m[2].replace(/\s*(?:a|–)\s*/i, "-").replace(/\s+/g, "") };
    if (field === "reps") {
      const r = v.replace(/^(\d{1,3})\s*(?:a|–)\s*(\d{1,3})$/i, "$1-$2");
      return r !== v ? { reps: r } : null;
    }
    return null;
  }
  if (field === "rest") {
    if (/^\d{1,3}$/.test(v)) {
      const n = parseInt(v, 10);
      return { rest: n <= 5 ? `${n} min` : `${n}s` };
    }
    if (/^\d+[.,]\d+$/.test(v)) return { rest: `${v.replace(".", ",")} min` };
    return null;
  }
  // cadência
  const digits = v.replace(/[\s./-]/g, "");
  if (/^[\dxX]{4}$/.test(digits) && digits !== v) return { cadence: digits.toUpperCase() };
  return null;
}
