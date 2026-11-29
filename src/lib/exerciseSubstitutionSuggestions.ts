import { getLibraryEntry, loadLibrary, type LibraryEntry } from "@/lib/exerciseLibrary";
import { classifyExerciseByName } from "@/lib/muscleGroupClassifier";
import { toExerciseKey } from "@/lib/workoutTypes";
import { loadSubstitutionPreferences, rankPersonalAlternatives, type AlternativeSuggestion } from "@/lib/exerciseSubstitutionMemory";

/** Trial suggestions only: no prescription changes or student-side automation. */
export function rankExerciseAlternatives(
  name: string,
  source: LibraryEntry | null,
  entries: LibraryEntry[],
): LibraryEntry[] {
  const classification = classifyExerciseByName(name);
  const group = source?.primaryMuscleGroup ?? classification.primary;
  if (!group || !name.trim()) return [];
  const sourceKey = toExerciseKey(name);
  const keyword = classifyExerciseByName(source?.displayName ?? name).matchedKeyword;
  const secondary = source?.secondaryMuscleGroups ?? classification.secondary;
  const score = (entry: LibraryEntry) => {
    const candidate = classifyExerciseByName(entry.displayName);
    return (keyword && candidate.matchedKeyword === keyword ? 10 : 0)
      + entry.secondaryMuscleGroups.filter((g) => secondary.includes(g)).length;
  };
  return entries
    .filter((entry) => entry.key !== source?.key && entry.key !== sourceKey
      && toExerciseKey(entry.displayName) !== sourceKey
      && entry.primaryMuscleGroup === group)
    .sort((a, b) => score(b) - score(a) || a.displayName.localeCompare(b.displayName, "pt-BR"));
}

export async function resolveSubstitutionSource(name: string, gifKey?: string): Promise<LibraryEntry | null> {
  const library = await loadLibrary();
  const key = toExerciseKey(name.trim());
  return await getLibraryEntry(name, gifKey)
    ?? [...library.values()].find((entry) => toExerciseKey(entry.displayName) === key
      || entry.aliases.some((alias) => toExerciseKey(alias) === key)) ?? null;
}

export async function getSubstitutionSourceKey(name: string, gifKey?: string): Promise<string> {
  return (await resolveSubstitutionSource(name, gifKey))?.key ?? toExerciseKey(name.trim());
}

export async function getExerciseAlternatives(name: string, gifKey?: string, coachId?: string | null): Promise<AlternativeSuggestion[]> {
  const library = [...(await loadLibrary()).values()];
  const source = await resolveSubstitutionSource(name, gifKey);
  const sourceKey = source?.key ?? toExerciseKey(name.trim());
  const fallback = rankExerciseAlternatives(name, source, library);
  if (!coachId || !sourceKey) return fallback;
  const preferences = await loadSubstitutionPreferences(coachId, sourceKey);
  // Ignore renamed aliases of the source too; explicit personal choices may span groups.
  const candidates = library.filter((e) => e.key !== sourceKey && toExerciseKey(e.displayName) !== toExerciseKey(name.trim()));
  return rankPersonalAlternatives(sourceKey, fallback, candidates, preferences);
}