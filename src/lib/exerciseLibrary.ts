import { supabase } from "@/integrations/supabase/client";
import { sb } from "@/integrations/supabase/untyped";
import { toExerciseKey } from "@/lib/workoutTypes";
import { classifyExerciseByName, type MuscleGroup } from "@/lib/muscleGroupClassifier";

export const EXERCISE_GIFS_BUCKET = "exercicios-gifs";

export interface LibraryEntry {
  key: string;
  displayName: string;
  aliases: string[];
  url: string;
  primaryMuscleGroup: MuscleGroup | null;
  secondaryMuscleGroups: MuscleGroup[];
}

let cache: Map<string, LibraryEntry> | null = null;
let inflight: Promise<Map<string, LibraryEntry>> | null = null;
let nameIndex: Map<string, LibraryEntry> | null = null;

// ── Match por nome mais tolerante ───────────────────────────────────────────
// Muitos protocolos têm exercícios sem gifKey (digitados à mão, gerados pela
// IA, modelos antigos, troca de exercício na semana). Antes, o nome só achava
// o GIF se fosse idêntico à chave ("Supino reto com halteres" ≠
// "supino_reto_halteres") e o aluno via "Gif de execução não encontrado".
// Agora o nome também casa com o nome de exibição, os apelidos e uma forma
// "solta" (sem preposições, parênteses, plural e acentos), sempre exata —
// nunca por semelhança, para não mostrar o GIF de outro exercício.
const STOPWORDS = new Set(["com", "de", "da", "do", "das", "dos", "na", "no", "nas", "nos", "em", "a", "o", "as", "os", "e", "para", "pela", "pelo", "ao", "x", "c"]);
const TOKEN_SYNONYMS: Record<string, string> = {
  haltere: "halter", halteres: "halter", halter: "halter", dumbbell: "halter", dumbell: "halter",
  maquinas: "maquina", barras: "barra", cabos: "cabo",
};

/** Forma solta do nome: tokens sem preposições/plural/parênteses, em ordem alfabética. */
export function looseExerciseKey(name: string): string {
  const base = toExerciseKey(String(name ?? "").replace(/\([^)]*\)/g, " ").replace(/[-/+]/g, " "));
  const tokens = base.split("_").filter(Boolean).filter((t) => !STOPWORDS.has(t)).map((t) => {
    if (TOKEN_SYNONYMS[t]) return TOKEN_SYNONYMS[t];
    const singular = t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t;
    return TOKEN_SYNONYMS[singular] ?? singular;
  });
  return [...new Set(tokens)].sort().join("_");
}

/** Índice nome → entrada: chave, nome de exibição, apelidos e forma solta. */
export function buildNameIndex(entries: Iterable<LibraryEntry>): Map<string, LibraryEntry> {
  const idx = new Map<string, LibraryEntry>();
  const put = (k: string, e: LibraryEntry) => { if (k && !idx.has(k)) idx.set(k, e); };
  const list = [...entries];
  // 1º as formas exatas (chave/nome/apelido), depois as soltas — exata nunca perde para solta.
  for (const e of list) {
    put(e.key, e);
    put(toExerciseKey(e.displayName), e);
    e.aliases.forEach((a) => put(toExerciseKey(a), e));
  }
  for (const e of list) {
    put("~" + looseExerciseKey(e.key.replace(/_/g, " ")), e);
    put("~" + looseExerciseKey(e.displayName), e);
    e.aliases.forEach((a) => put("~" + looseExerciseKey(a), e));
  }
  return idx;
}

/** Acha a entrada por gifKey (preferencial) ou pelo nome, com o índice tolerante. */
export function resolveLibraryEntry(
  lib: Map<string, LibraryEntry>,
  index: Map<string, LibraryEntry>,
  exerciseName?: string | null,
  gifKey?: string | null,
): LibraryEntry | null {
  if (gifKey && lib.has(gifKey)) return lib.get(gifKey)!;
  const name = String(exerciseName ?? "").trim();
  if (!name) return null;
  return lib.get(toExerciseKey(name))
    ?? index.get(toExerciseKey(name))
    ?? index.get("~" + looseExerciseKey(name))
    ?? null;
}

function getNameIndex(lib: Map<string, LibraryEntry>): Map<string, LibraryEntry> {
  if (!nameIndex) nameIndex = buildNameIndex(lib.values());
  return nameIndex;
}

/**
 * Limpa o cache em memória da biblioteca. Precisa ser chamada depois de
 * qualquer escrita em `exercise_library` (upload de gif novo, classificação),
 * senão buscas/matches na mesma aba continuam usando os dados antigos até
 * o próximo reload da página.
 */
export function invalidateExerciseLibraryCache(): void {
  cache = null;
  inflight = null;
  nameIndex = null;
  clearStoredLibrary();
}

// ── Cópia da biblioteca no aparelho ─────────────────────────────────────────
// A biblioteca tem mais de 1000 exercícios (2+ consultas). Só em memória ela era
// baixada de novo a CADA abertura do app — no 4G da academia o GIF demorava.
// Agora fica guardada no aparelho: abre na hora com a cópia salva e, se ela tem
// mais de 30 min, atualiza em segundo plano (GIF novo aparece na próxima vez).
const STORE_KEY = "exlib:v1";
const REFRESH_AFTER_MS = 30 * 60 * 1000;
const STORE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function readStoredLibrary(): { at: number; entries: LibraryEntry[] } | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v?: number; at?: number; entries?: unknown };
    if (parsed.v !== 1 || typeof parsed.at !== "number" || !Array.isArray(parsed.entries)) return null;
    if (Date.now() - parsed.at > STORE_MAX_AGE_MS) return null;
    const entries = (parsed.entries as LibraryEntry[]).filter(
      (e) => e && typeof e.key === "string" && typeof e.url === "string" && typeof e.displayName === "string",
    );
    return entries.length ? { at: parsed.at, entries } : null;
  } catch {
    return null;
  }
}

function writeStoredLibrary(map: Map<string, LibraryEntry>): void {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, at: Date.now(), entries: [...map.values()] }));
  } catch {
    /* sem espaço ou modo privado: segue só com a memória */
  }
}

function clearStoredLibrary(): void {
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignora */ }
}

type LibraryRow = {
  exercise_key: string;
  file_name: string;
  display_name: string | null;
  aliases: string[] | null;
  primary_muscle_group: string | null;
  secondary_muscle_groups: string[] | null;
};

/** Baixa a biblioteca inteira, em páginas. `null` = falhou (rede/servidor). */
async function fetchLibrary(): Promise<Map<string, LibraryEntry> | null> {
  const map = new Map<string, LibraryEntry>();
  // O Supabase devolve no máximo 1000 linhas por consulta: a biblioteca passou
  // disso e os GIFs depois da linha 1000 (em ordem de chave) apareciam para o
  // aluno como "não encontrado". Agora busca em páginas até acabar.
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("exercise_library")
      // display_name/aliases/grupos foram adicionados via migrations aditivas; usamos any-cast
      // porque os types gerados podem ainda não conter as novas colunas.
      .select("exercise_key, file_name, display_name, aliases, primary_muscle_group, secondary_muscle_groups")
      // Exclui linhas "só classificação" — criadas pelo RPC classify_exercise_library_entry
      // (disparado no onBlur do picker para registrar grupo muscular) quando o exercício
      // ainda não tem gif de verdade. Sem esse filtro, essas linhas entram no mapa com
      // file_name nulo e getPublicUrl(null) gera uma URL quebrada em vez de "sem gif".
      .not("file_name", "is", null)
      .order("exercise_key", { ascending: true })
      .range(from, from + PAGE - 1) as unknown as { data: LibraryRow[] | null; error: unknown };
    if (error || !data) return null;
    for (const row of data) {
      if (!row.file_name) continue;
      const { data: pub } = supabase.storage
        .from(EXERCISE_GIFS_BUCKET)
        .getPublicUrl(row.file_name);
      map.set(row.exercise_key, {
        key: row.exercise_key,
        displayName: row.display_name?.trim() || row.exercise_key.replace(/_/g, " "),
        aliases: row.aliases ?? [],
        url: pub.publicUrl,
        primaryMuscleGroup: (row.primary_muscle_group as MuscleGroup | null) ?? null,
        secondaryMuscleGroups: (row.secondary_muscle_groups as MuscleGroup[] | null) ?? [],
      });
    }
    if (data.length < PAGE) break;
  }
  return map;
}

let backgroundRefresh: Promise<void> | null = null;
function refreshLibraryInBackground(): void {
  if (backgroundRefresh) return;
  backgroundRefresh = (async () => {
    const fresh = await fetchLibrary();
    // Se alguém limpou o cache no meio do caminho (upload novo), o próximo load já busca de novo.
    if (fresh && fresh.size > 0 && cache) {
      cache = fresh;
      nameIndex = null;
      writeStoredLibrary(fresh);
    }
  })().catch(() => undefined).finally(() => { backgroundRefresh = null; });
}

/**
 * Exportada (era função privada do módulo) para permitir que telas que
 * precisam do Map inteiro — ex. WeeklyVolumeDashboard.tsx, que roda
 * `calculateWeeklyVolume` de forma síncrona sobre todos os exercícios da
 * semana de uma vez — resolvam a Promise UMA vez e guardem o resultado em
 * estado local, em vez de repetir N chamadas a `getLibraryEntry` (uma por
 * exercício). Continua sendo o MESMO cache/inflight-promise usado por todo
 * o resto do arquivo — não é uma segunda fonte de dados.
 */
export async function loadLibrary(): Promise<Map<string, LibraryEntry>> {
  if (cache) return cache;
  if (inflight) return inflight;

  const stored = readStoredLibrary();
  if (stored) {
    cache = new Map(stored.entries.map((e) => [e.key, e]));
    nameIndex = null;
    if (Date.now() - stored.at > REFRESH_AFTER_MS) refreshLibraryInBackground();
    return cache;
  }

  inflight = (async () => {
    const map = await fetchLibrary();
    // Falhou (rede/servidor): não guarda o mapa vazio/parcial — senão o aluno
    // ficaria sem GIF até recarregar o app. A próxima chamada tenta de novo.
    if (!map) {
      inflight = null;
      return new Map<string, LibraryEntry>();
    }
    cache = map;
    writeStoredLibrary(map);
    return map;
  })();

  return inflight;
}

/**
 * Retorna a URL pública do gif do exercício, ou null se não houver match na biblioteca.
 * Se `gifKey` for informado e existir na lib, resolve por ele diretamente (match garantido).
 * Caso contrário, cai no fallback por nome — mantendo compatibilidade com protocolos
 * antigos que nunca gravaram gifKey.
 */
export async function getExerciseGifUrl(
  exerciseName: string,
  gifKey?: string,
): Promise<string | null> {
  const lib = await loadLibrary();
  return resolveLibraryEntry(lib, getNameIndex(lib), exerciseName, gifKey)?.url ?? null;
}

/**
 * Busca em memória por exercícios cujo `exercise_key`, `display_name` ou algum alias
 * contém o termo. Case/acento-insensitive.
 */
export async function searchExerciseLibrary(
  query: string,
  limit = 8,
): Promise<Array<{ key: string; displayName: string; url: string }>> {
  const lib = await loadLibrary();
  const q = query.trim();
  if (!q) return [];
  const needle = toExerciseKey(q);
  const results: Array<{ key: string; displayName: string; url: string; score: number }> = [];
  for (const entry of lib.values()) {
    const haystacks = [entry.key, toExerciseKey(entry.displayName), ...entry.aliases.map(toExerciseKey)];
    let score = -1;
    for (const h of haystacks) {
      if (h === needle) { score = 100; break; }
      if (h.startsWith(needle)) { score = Math.max(score, 50); continue; }
      if (h.includes(needle)) { score = Math.max(score, 10); }
    }
    if (score >= 0) {
      results.push({ key: entry.key, displayName: entry.displayName, url: entry.url, score });
    }
  }
  results.sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
  return results.slice(0, limit).map(({ key, displayName, url }) => ({ key, displayName, url }));
}

/**
 * Lista TODAS as entradas da biblioteca, ordenadas por nome — usado por
 * telas de navegação/seleção em massa (ex.: CoachExerciseLibraryDialog).
 * Reaproveita o mesmo cache de `loadLibrary()` usado por `searchExerciseLibrary`;
 * não é uma fonte de dados paralela.
 */
export async function listAllLibraryExercises(): Promise<
  Array<{ key: string; displayName: string; url: string; primaryMuscleGroup: MuscleGroup | null }>
> {
  const lib = await loadLibrary();
  return [...lib.values()]
    .map(({ key, displayName, url, primaryMuscleGroup }) => ({
      key, displayName, url,
      // Sem grupo cadastrado: usa o classificador pelo nome (para o filtro por músculo).
      primaryMuscleGroup: primaryMuscleGroup ?? classifyExerciseByName(displayName).primary,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "pt-BR"));
}

/** Entrada da biblioteca por gifKey (preferencial) ou nome. */
export async function getLibraryEntry(
  exerciseName?: string | null,
  gifKey?: string | null,
): Promise<LibraryEntry | null> {
  const lib = await loadLibrary();
  return resolveLibraryEntry(lib, getNameIndex(lib), exerciseName, gifKey);
}

/**
 * Lista alternativas da biblioteca que compartilham o mesmo grupo muscular
 * primário — usado pelo aluno no Modo Treino para trocar um exercício
 * (ex.: aparelho ocupado) sem sair do estímulo prescrito.
 */
export async function listExercisesByMuscleGroup(
  group: MuscleGroup,
  excludeKey?: string | null,
  limit = 40,
): Promise<LibraryEntry[]> {
  const lib = await loadLibrary();
  return [...lib.values()]
    .filter((e) => e.primaryMuscleGroup === group && e.key !== excludeKey)
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
    .slice(0, limit);
}

/**
 * Upsert de classificação de grupo muscular para um exercício. Usado pelo
 * picker do coach (quando o coach digita um exercício novo, silenciosamente)
 * e pelo prompt inline de "grupo muscular" (quando o coach preenche a
 * pergunta opcional). Nunca sobrescreve uma classificação `manual`
 * existente com um valor menos confiável (`auto` ou `unclassified`).
 *
 * Este é o único caminho que grava exercícios sem `file_name` — o campo
 * foi tornado opcional na mesma migration que criou as colunas de grupo
 * muscular, justamente para permitir esse cadastro leve.
 */
export async function upsertExerciseClassification(params: {
  exerciseKey: string;
  displayName: string;
  primaryMuscleGroup: MuscleGroup | null;
  secondaryMuscleGroups: MuscleGroup[];
  source: "auto" | "manual" | "unclassified";
}): Promise<{ ok: boolean; error?: string }> {
  try {
    // A prioridade manual > auto > unclassified é resolvida atomicamente
    // dentro da função de banco (SECURITY DEFINER), que também é o único
    // caminho de escrita autorizado para coaches (role user) — INSERT/UPDATE
    // direto na tabela exige role admin via RLS.
    const { error } = await sb.rpc("classify_exercise_library_entry", {
      p_exercise_key: params.exerciseKey,
      p_display_name: params.displayName,
      p_primary_group: params.primaryMuscleGroup,
      p_secondary_groups: params.secondaryMuscleGroups,
      p_source: params.source,
    });

    // Invalida cache local para próximas buscas verem o novo item.
    if (!error) {
      invalidateExerciseLibraryCache();
    }
    return { ok: !error, error: error?.message };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "erro desconhecido" };
  }
}
