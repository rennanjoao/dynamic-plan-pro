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

/** Segunda-feira, à meia-noite, da semana de `now`. */
export function weekStart(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Os sete dias (segunda a domingo) da semana de `now`. */
export function weekDates(now: Date = new Date()): Date[] {
  const start = weekStart(now);
  return Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

/** Dias com treino em cada uma das últimas `weeks` semanas; a última é a atual. */
export function weeklyTrainingCounts(dates: string[], now: Date = new Date(), weeks = 4): number[] {
  const counts = Array.from({ length: weeks }, () => 0);
  const current = weekStart(now).getTime();
  for (const key of new Set(dates.map((d) => localDateKey(d)).filter(Boolean))) {
    const [y, m, d] = key.split("-").map(Number);
    const ago = Math.round((current - weekStart(new Date(y, m - 1, d)).getTime()) / (7 * 86_400_000));
    if (ago >= 0 && ago < weeks) counts[weeks - 1 - ago] += 1;
  }
  return counts;
}

type HomeMeal = { name?: unknown; time?: unknown; day_type?: unknown };

/**
 * Próxima refeição de hoje com horário marcado, ou null. Só considera as
 * refeições do tipo do dia (treino ou descanso), como a tela de dieta.
 */
export function nextMeal(
  meals: unknown,
  dayType: "training" | "rest",
  now: Date = new Date(),
): { name: string; time: string } | null {
  const clock = now.getHours() * 60 + now.getMinutes();
  let best: { name: string; time: string; at: number } | null = null;
  for (const meal of (Array.isArray(meals) ? meals : []) as HomeMeal[]) {
    if ((meal?.day_type === "training" || meal?.day_type === "rest") && meal.day_type !== dayType) continue;
    const name = typeof meal?.name === "string" ? meal.name.trim() : "";
    const time = typeof meal?.time === "string" ? meal.time.trim() : "";
    const m = time.match(/^(\d{1,2}):(\d{2})$/);
    if (!name || !m || Number(m[1]) > 23 || Number(m[2]) > 59) continue;
    const at = Number(m[1]) * 60 + Number(m[2]);
    if (at >= clock && (!best || at < best.at)) best = { name, time, at };
  }
  return best && { name: best.name, time: best.time };
}
