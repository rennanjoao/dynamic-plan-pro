import { supabase } from "@/integrations/supabase/client";
import type { LibraryEntry } from "@/lib/exerciseLibrary";

export interface SubstitutionPreference {
  substitute_exercise_key: string;
  confirmation_count: number;
  last_confirmed_at: string;
}

export type AlternativeSuggestion = LibraryEntry & { learned?: boolean };

/** A recent choice can outweigh an old habit; unconfirmed candidates never gain weight. */
export function rankPersonalAlternatives(
  sourceKey: string,
  fallback: LibraryEntry[],
  library: LibraryEntry[],
  preferences: SubstitutionPreference[],
  now = Date.now(),
): AlternativeSuggestion[] {
  const score = (p: SubstitutionPreference) => {
    const date = Date.parse(p.last_confirmed_at);
    const days = Number.isFinite(date) ? Math.max(0, now - date) / 86_400_000 : Infinity;
    return 4 * Math.exp(-days / 30) + 0.5 * Math.log1p(p.confirmation_count);
  };
  const byKey = new Map(library.map((entry) => [entry.key, entry]));
  const learned = preferences
    .filter((p) => p.confirmation_count > 0 && p.substitute_exercise_key !== sourceKey && byKey.has(p.substitute_exercise_key))
    .sort((a, b) => score(b) - score(a) || a.substitute_exercise_key.localeCompare(b.substitute_exercise_key));
  const result: AlternativeSuggestion[] = [];
  const included = new Set([sourceKey]);
  for (const p of learned) {
    const entry = byKey.get(p.substitute_exercise_key);
    if (!entry || included.has(entry.key)) continue;
    included.add(entry.key);
    result.push({ ...entry, learned: true });
  }
  for (const entry of fallback) {
    if (included.has(entry.key)) continue;
    included.add(entry.key);
    result.push(entry);
  }
  return result;
}

export async function loadSubstitutionPreferences(coachId: string, sourceKey: string): Promise<SubstitutionPreference[]> {
  const { data, error } = await supabase.from("coach_exercise_substitutions")
    .select("substitute_exercise_key, confirmation_count, last_confirmed_at")
    .eq("coach_id", coachId).eq("source_exercise_key", sourceKey);
  if (error) throw error;
  return data ?? [];
}

/** Actor comes from the server session, never from a caller-supplied professional id. */
export async function confirmSubstitutionPreference(sourceKey: string, substituteKey: string): Promise<void> {
  const { error } = await supabase.rpc("confirm_exercise_substitution", {
    p_source_key: sourceKey, p_substitute_key: substituteKey,
  });
  if (error) throw error;
}