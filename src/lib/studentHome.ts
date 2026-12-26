/**
 * Regras da tela inicial da aluna (funções puras, sem banco).
 */
import { localDateKey } from "@/lib/dateOnly";

/** Texto gravado em workout_sessions pelo botão "Já treinei hoje". */
export const MANUAL_CONFIRM_NOTE = "Confirmado manualmente pelo aluno";

/**
 * Dias com treino feito: o que o Modo Treino conclui (workout_progress) e o que
 * a aluna confirma no botão "Já treinei hoje" (workout_sessions).
 */
export function doneWorkoutDates(
  progress: { completed_at: string | null }[] | undefined,
  confirmed: { started_at: string | null }[] | undefined,
): string[] {
  return [
    ...(progress ?? []).map((l) => l.completed_at),
    ...(confirmed ?? []).map((l) => l.started_at),
  ].filter((d): d is string => !!d);
}

/** Dias seguidos com treino, contando até hoje ou ontem. */
export function calcStreak(dates: string[]): number {
  const days = [...new Set(dates.map((d) => localDateKey(d)))].sort().reverse();
  if (!days.length) return 0;

  const yesterdayDate = new Date(); yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  if (days[0] !== localDateKey() && days[0] !== localDateKey(yesterdayDate)) return 0;

  let streak = 0;
  let cursor = new Date(days[0]);
  for (const day of days) {
    const d = new Date(day);
    if (Math.round((cursor.getTime() - d.getTime()) / 86400000) > 1) break;
    streak++;
    cursor = d;
  }
  return streak;
}

/**
 * "Impressão digital" das diretrizes e suplementos do protocolo. Muda quando o
 * treinador muda o conteúdo; null quando não há nada para ler.
 */
export function guidelinesSignature(payload: Record<string, unknown> | null | undefined): string | null {
  const g = (payload?.guidelines ?? {}) as Record<string, unknown>;
  const texts = ["training", "diet", "weekOrganization", "supplementation"]
    .map((k) => (typeof g[k] === "string" ? (g[k] as string).trim() : ""));
  const supplements = Array.isArray(payload?.supplements) ? (payload.supplements as unknown[]) : [];
  if (!texts.some(Boolean) && supplements.length === 0) return null;

  const source = JSON.stringify([texts, supplements]);
  let hash = 5381;
  for (let i = 0; i < source.length; i++) hash = ((hash * 33) ^ source.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

const seenKey = (userId: string) => `guidelines_seen_${userId}`;

export function readSeenGuidelines(userId: string): string | null {
  try { return localStorage.getItem(seenKey(userId)); } catch { return null; }
}

export function saveSeenGuidelines(userId: string, signature: string): void {
  try { localStorage.setItem(seenKey(userId), signature); } catch { /* sem armazenamento: o destaque volta */ }
}
