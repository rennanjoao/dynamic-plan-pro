import { getLibraryEntry, loadLibrary, type LibraryEntry } from "@/lib/exerciseLibrary";
import { classifyExerciseByName } from "@/lib/muscleGroupClassifier";
import { toExerciseKey } from "@/lib/workoutTypes";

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

export async function getExerciseAlternatives(name: string, gifKey?: string): Promise<LibraryEntry[]> {
  const library = await loadLibrary();
  const key = toExerciseKey(name);
  const source = await getLibraryEntry(name, gifKey)
    ?? [...library.values()].find((entry) => toExerciseKey(entry.displayName) === key
      || entry.aliases.some((alias) => toExerciseKey(alias) === key)) ?? null;
  return rankExerciseAlternatives(name, source, [...library.values()]);
}