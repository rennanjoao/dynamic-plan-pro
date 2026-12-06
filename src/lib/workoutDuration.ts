/**
 * workoutDuration.ts — tempo médio estimado de um treino, enquanto o coach monta.
 *
 * Por exercício:
 *   montagem (aquecimento, carga, ajuste do aparelho, deslocamento)
 *   + séries × tempo da série (reps × segundos por rep pela cadência)
 *   + descanso entre as séries e a troca para o próximo exercício.
 *
 * A montagem depende do exercício: levantamento terra, agachamento livre,
 * supino com barra, hip thrust… pedem séries de aproximação e anilhas
 * (mais tempo); máquina e cabo são rápidos. Sem descanso escrito, usa um
 * padrão pelo tipo do exercício. Drop set e rest-pause somam tempo; bi-set
 * divide o descanso com o par.
 *
 * Devolve faixa (min–max) porque a prescrição costuma ser faixa ("3 a 4
 * séries", "8 a 12 reps", "60 a 90s").
 */
import { parseRestTime } from "@/lib/timeParser";
import { isMobilityExercise } from "@/lib/protocolSchema";
import { resolveExerciseInWeek, type PeriodizationLike } from "@/lib/prescriptionResolve";
import { groupInfoAt } from "@/lib/exerciseGroups";

export type ExerciseLoad = "heavy" | "compound" | "isolation" | "mobility";

interface ExLike {
  name?: string;
  sets?: string;
  reps?: string;
  cadence?: string;
  rest?: string;
  notes?: string;
  is_mobility?: boolean;
  __id?: string;
  groupId?: string;
}

const norm = (s: unknown) =>
  String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

// Barra livre pesada: séries de aproximação + anilhas.
const HEAVY = [
  "levantamento terra", "terra sumo", "terra romeno", "deadlift", "rdl",
  "agachamento livre", "agachamento com barra", "agachamento frontal", "agachamento back", "back squat", "front squat",
  "supino reto com barra", "supino reto barra", "supino com barra", "supino inclinado com barra", "supino inclinado barra",
  "hip thrust", "elevacao pelvica com barra", "elevacao pelvica barra",
  "desenvolvimento militar", "desenvolvimento com barra", "remada curvada", "good morning", "bom dia",
  "stiff com barra", "stiff barra", "arranco", "snatch", "clean", "power clean",
];
// Multiarticulares com halter, máquina guiada ou peso do corpo.
const COMPOUND = [
  "agachamento", "leg press", "hack", "smith", "supino", "desenvolvimento", "remada", "afundo", "bulgaro",
  "passada", "avanco", "barra fixa", "puxada", "paralela", "mergulho", "stiff", "terra", "elevacao pelvica",
  "levantamento", "pull over", "pullover", "flexao de braco", "step up", "subida no banco",
];

export function classifyExercise(ex: ExLike): ExerciseLoad {
  if (isMobilityExercise(ex)) return "mobility";
  const n = norm(ex.name);
  if (!n) return "isolation";
  // Halter/máquina tira o "pesado" de nomes como "supino com halteres".
  const light = /halter|maquina|cabo|polia|crossover|articulado|guiado/.test(n);
  if (!light && HEAVY.some((k) => n.includes(k))) return "heavy";
  if (HEAVY.some((k) => n.includes(k)) || COMPOUND.some((k) => n.includes(k))) return "compound";
  return "isolation";
}

/** Montagem do exercício, em segundos. */
export const SETUP_SECONDS: Record<ExerciseLoad, number> = { heavy: 240, compound: 120, isolation: 60, mobility: 20 };
/** Descanso padrão quando o coach não escreveu. */
export const DEFAULT_REST_SECONDS: Record<ExerciseLoad, number> = { heavy: 150, compound: 105, isolation: 60, mobility: 15 };
const DEFAULT_SETS = 3;
const DEFAULT_REPS = 10;
const DEFAULT_SEC_PER_REP = 3;

const nums = (s: string) => [...s.replace(",", ".").matchAll(/\d+(?:\.\d+)?/g)].map((m) => parseFloat(m[0]));

/** "4" → [4,4]; "3 a 4 séries" → [3,4]; "" → padrão. */
export function parseRange(s: string | undefined, fallback: number, maxValid = 100): [number, number] {
  const v = nums(String(s ?? "")).filter((n) => n > 0 && n <= maxValid);
  if (v.length === 0) return [fallback, fallback];
  const lo = Math.min(v[0], v[1] ?? v[0]);
  const hi = Math.max(v[0], v[1] ?? v[0]);
  return [lo, hi];
}

/** Reps → segundos de execução da série (por rep, ou direto quando é tempo: "30s", "1 min"). */
function setWorkSeconds(reps: string | undefined, secPerRep: number): [number, number] {
  const r = norm(reps);
  if (/\d\s*(s|seg|segundos?|min|minutos?)\b/.test(r) && !/rep/.test(r)) {
    const t = parseRestTime(r);
    if (t.length) return [t[0], t[t.length - 1]];
  }
  if (/falha|amrap|max/.test(r) && nums(r).length === 0) return [12 * secPerRep, 15 * secPerRep];
  const [lo, hi] = parseRange(r, DEFAULT_REPS, 100);
  return [lo * secPerRep, hi * secPerRep];
}

/** Cadência → segundos por repetição. "3010" → 4; "2s conc / 3s exc" → 5; vazio → 3. */
export function secondsPerRep(cadence: string | undefined): number {
  const c = norm(cadence);
  if (!c) return DEFAULT_SEC_PER_REP;
  const tempo = c.match(/^(\d)[-\s]?(\d|x)[-\s]?(\d)[-\s]?(\d|x)$/);
  if (tempo) {
    const sum = [tempo[1], tempo[2], tempo[3], tempo[4]].reduce((a, d) => a + (d === "x" ? 1 : parseInt(d, 10)), 0);
    return Math.min(12, Math.max(2, sum));
  }
  const v = nums(c);
  if (v.length === 0) return DEFAULT_SEC_PER_REP;
  // "1-2s exc" conta a média do intervalo; soma concêntrica + excêntrica.
  const parts = c.split(/\/|\+|,|;| e /).map((p) => nums(p)).filter((p) => p.length);
  const total = parts.reduce((a, p) => a + (p.length > 1 ? (p[0] + p[1]) / 2 : p[0]), 0);
  return Math.min(12, Math.max(2, total || DEFAULT_SEC_PER_REP));
}

export interface ExerciseEstimate {
  load: ExerciseLoad;
  minSeconds: number;
  maxSeconds: number;
}

/** `noRest`: exercício do meio de um bi-set (vai direto para o próximo, sem descanso). */
export function estimateExercise(ex: ExLike, noRest = false): ExerciseEstimate {
  const load = classifyExercise(ex);
  const text = norm(`${ex.reps ?? ""} ${ex.notes ?? ""} ${ex.sets ?? ""}`);
  const [sLo, sHi] = parseRange(ex.sets, load === "mobility" ? 1 : DEFAULT_SETS, 20);
  const spr = secondsPerRep(ex.cadence);
  const [wLo, wHi] = setWorkSeconds(ex.reps, spr);
  const restParsed = parseRestTime(ex.rest);
  let [rLo, rHi] = restParsed.length
    ? [restParsed[0], restParsed[restParsed.length - 1]]
    : [DEFAULT_REST_SECONDS[load], DEFAULT_REST_SECONDS[load]];
  if (noRest) { rLo = 0; rHi = 0; }
  else if (/bi[\s-]?set|superset|super[\s-]?serie|conjugad|tri[\s-]?set/.test(text)) { rLo /= 2; rHi /= 2; }
  const extraPerSet = (/drop/.test(text) ? 25 : 0) + (/rest[\s-]?pause|pausa[\s-]?descanso/.test(text) ? 30 : 0);
  // Cada série: pegar/ajustar (~5s) + execução + extra da técnica; descanso depois de cada série
  // (o da última vira a troca para o próximo exercício).
  const one = (sets: number, work: number, rest: number) => SETUP_SECONDS[load] + sets * (5 + work + extraPerSet + rest);
  return { load, minSeconds: Math.round(one(sLo, wLo, rLo)), maxSeconds: Math.round(one(sHi, wHi, rHi)) };
}

export interface WorkoutEstimate {
  minMinutes: number;
  maxMinutes: number;
  /** Média arredondada a 5 min, para o aviso curto. */
  avgMinutes: number;
  exercises: number;
}

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

export function estimateWorkout(exercises: ExLike[]): WorkoutEstimate {
  const valid = exercises.filter((e) => norm(e.name));
  let lo = 0;
  let hi = 0;
  valid.forEach((e, i) => {
    const g = groupInfoAt(valid, i);
    // Do meio do bi-set: só conta o descanso que o coach pôs (entre os exercícios).
    const r = estimateExercise(e, !!g && g.pos < g.size - 1 && !parseRestTime(e.rest).length);
    lo += r.minSeconds; hi += r.maxSeconds;
  });
  const minMinutes = Math.round(lo / 60);
  const maxMinutes = Math.round(hi / 60);
  return { minMinutes, maxMinutes, avgMinutes: valid.length ? round5((lo + hi) / 2 / 60) : 0, exercises: valid.length };
}

/** Com periodização: o treino como fica em cada semana (séries/reps/descanso da semana ou da exceção). */
export function estimateWorkoutByWeek(
  day: { key: string; exercises: ExLike[] },
  per: PeriodizationLike | null | undefined,
): WorkoutEstimate[] {
  const weeks = per?.weeks?.length || 4;
  return Array.from({ length: weeks }, (_, w) =>
    estimateWorkout(day.exercises.map((ex, i) => resolveExerciseInWeek(ex as never, per, w, day.key, i) as ExLike)),
  );
}

/** Minutos de aeróbico ligados ao treino ("20 min", "30 a 40 min", "1h"). */
export function cardioMinutes(duration: string | undefined): number {
  const t = norm(duration);
  if (!t) return 0;
  const v = nums(t);
  if (!v.length) return 0;
  const avg = v.length > 1 ? (v[0] + v[1]) / 2 : v[0];
  return /\d\s*h\b|hora/.test(t) && avg <= 5 ? Math.round(avg * 60) : Math.round(avg);
}
