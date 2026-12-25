/**
 * Dificuldade por refeição. A aluna marca na hora (um toque), fica no aparelho
 * e segue junto no próximo check-in — onde o treinador vê qual refeição ajustar.
 */
export const MEAL_DIFFICULTY_REASONS = ["Muita quantidade", "Não me adaptei", "Sem tempo", "Fome"] as const;
export type MealDifficultyReason = (typeof MEAL_DIFFICULTY_REASONS)[number];

interface Mark { meal: string; reason: string; day: string }

const key = (userId: string) => `meal_difficulty:${userId}`;
const KEEP_DAYS = 60;

function read(userId: string): Mark[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key(userId)) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((m) => m?.meal && m?.reason && m?.day) : [];
  } catch {
    return [];
  }
}

function write(userId: string, marks: Mark[]) {
  try {
    if (marks.length === 0) localStorage.removeItem(key(userId));
    else localStorage.setItem(key(userId), JSON.stringify(marks));
  } catch { /* aparelho sem espaço: segue sem guardar */ }
}

export function reasonsMarked(userId: string, meal: string, day: string): string[] {
  return read(userId).filter((m) => m.meal === meal && m.day === day).map((m) => m.reason);
}

/** Marca ou desmarca no dia. Devolve os motivos marcados hoje nessa refeição. */
export function toggleDifficulty(userId: string, meal: string, reason: MealDifficultyReason, day: string): string[] {
  const oldest = new Date(Date.parse(`${day}T00:00:00Z`) - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  const marks = read(userId).filter((m) => m.day >= oldest);
  const same = (m: Mark) => m.meal === meal && m.reason === reason && m.day === day;
  write(userId, marks.some(same) ? marks.filter((m) => !same(m)) : [...marks, { meal, reason, day }]);
  return reasonsMarked(userId, meal, day);
}

/** Uma linha por refeição: "Almoço: sem tempo (3 dias), fome (1 dia)". */
export function summarizeDifficulties(userId: string): string[] {
  const byMeal = new Map<string, Map<string, number>>();
  for (const { meal, reason } of read(userId)) {
    const reasons = byMeal.get(meal) ?? new Map<string, number>();
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
    byMeal.set(meal, reasons);
  }
  return [...byMeal].map(([meal, reasons]) =>
    `${meal}: ${[...reasons]
      .sort((a, b) => b[1] - a[1])
      .map(([reason, days]) => `${reason.toLowerCase()} (${days} ${days === 1 ? "dia" : "dias"})`)
      .join(", ")}`);
}

/** Depois que o check-in foi enviado. */
export function clearDifficulties(userId: string): void {
  write(userId, []);
}
