/**
 * busyWeek.ts — "Semana Corrida": treino secundário (Full Body ou Upper/Lower)
 * que o coach monta FORA do protocolo e libera para a aluna usar quando a
 * rotina apertar.
 *
 * Decisões do Rennan (20/11/2026):
 *  - O coach cria o plano numa biblioteca e ativa para uma ou várias alunas.
 *    Cada aluna recebe uma CÓPIA independente (dá para ajustar só a dela);
 *    "atualizar nas alunas" reaplica a versão da biblioteca.
 *  - Ativado, fica opcional: a ALUNA escolhe quando trocar e quando voltar.
 *    Sem prazo — segue a rotina dela.
 *  - Sequência A · descanso · B · descanso (ou A/B/C): o app sugere o próximo
 *    da rotação; treinou em dias seguidos → ordem invertida (configurável por
 *    treino, ver workoutInversion.ts). Mobilidade sempre antes.
 *  - Periodização com liga/desliga no plano (desligada = faixa fixa).
 *  - Dieta (revisão 20/11 noite): o plano tem a MESMA faixa da semana do
 *    treino atual — dias com treino/descanso e carbo Alto/Base/Baixo por dia,
 *    ajustados pelo coach no mesmo lugar. A dieta da aluna usa essa semana com
 *    os mesmos botões "Hoje não vou treinar / Hoje vou treinar". Os treinos
 *    em si seguem a rotação (ela escolhe quando treinar).
 *
 * Arquivo puro (sem Supabase/React) — testado em busyWeek.test.ts.
 */
import { z } from "zod";
import { PeriodizationSchema, WorkoutDaySchema, type ProtocolPayload } from "./protocolSchema";
import { DAY_KEYS, normalizeCarb, type CarbLevel } from "./weekCycle";
import { localDateKey } from "./dateOnly";
import type { SessionMark } from "./workoutInversion";

export const BUSY_KEY_PREFIX = "SC_";
export type BusyKind = "fullbody" | "upper_lower";

export const BUSY_KIND_LABEL: Record<BusyKind, string> = {
  fullbody: "Full Body",
  upper_lower: "Upper / Lower",
};

const CarbLevelSchema = z.enum(["high", "base", "off"]).catch("base");

export const BusyWeekPayloadSchema = z.object({
  workouts: z.array(WorkoutDaySchema).default([]),
  periodization: PeriodizationSchema.default({} as never),
  /** Dia da semana → treino (SC_A…) ou "REST". Mesma faixa do protocolo. */
  weekDays: z.record(z.string()).catch({}).default({}),
  /** Dia da semana → carbo (high/base/off). Mesma faixa do protocolo. */
  carbCycle: z.record(z.string()).catch({}).default({}),
  restNotes: z.string().max(2000).catch("").default(""),
  /** Legado (planos criados antes da faixa da semana): vira o carbo padrão dos dias. */
  dietRule: z
    .object({
      training: CarbLevelSchema.default("base"),
      rest: CarbLevelSchema.default("off"),
    })
    .default({ training: "base", rest: "off" }),
  /** Legado — hoje vem da faixa da semana (busyTrainingDays). */
  sessionsPerWeek: z.number().int().min(1).max(6).catch(3).default(3),
  /** Recado curto para a aluna (opcional). */
  note: z.string().max(500).catch("").default(""),
});
export type BusyWeekPayload = z.infer<typeof BusyWeekPayloadSchema>;

export function isBusyKey(key: string | null | undefined): boolean {
  return typeof key === "string" && key.startsWith(BUSY_KEY_PREFIX);
}

export function busyLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/**
 * Normaliza o plano: chaves SC_A, SC_B… (nunca colidem com A/B/C do
 * protocolo, então histórico e cargas não se misturam com o treino padrão) e
 * inversão "dias seguidos" como padrão de cada treino.
 */
export function normalizeBusyPayload(raw: unknown): BusyWeekPayload {
  // Nunca zerar o plano por causa de UM campo fora do formato (ex.: gifKey
  // null, séries como número vindas de modelo/importação). Antes, qualquer
  // campo assim fazia o plano inteiro virar vazio — e era salvo vazio
  // (bug "o treino sumiu", Mayane, 21/11/2026).
  const clean = sanitizeBusyRaw(raw);
  const parsed = BusyWeekPayloadSchema.safeParse(clean);
  const base = parsed.success ? parsed.data : parseBusyLeniently(clean);
  const renames = new Map<string, string>();
  const workouts = base.workouts.map((w, i) => {
    const key = `${BUSY_KEY_PREFIX}${busyLetter(i)}`;
    if (w.key !== key) renames.set(w.key, key);
    return { ...w, key };
  });
  // Overrides posicionais da periodização seguem a chave nova.
  let periodization = base.periodization;
  if (renames.size > 0 && periodization?.overrides) {
    const overrides: typeof periodization.overrides = {};
    for (const [week, byEx] of Object.entries(periodization.overrides)) {
      const next: Record<string, (typeof byEx)[string]> = {};
      for (const [slot, patch] of Object.entries(byEx ?? {})) {
        const cut = slot.lastIndexOf("_");
        const dayKey = cut > 0 ? slot.slice(0, cut) : slot;
        const renamed = renames.get(dayKey);
        next[renamed ? `${renamed}${slot.slice(cut)}` : slot] = patch;
      }
      overrides[week] = next;
    }
    periodization = { ...periodization, overrides };
  }
  const keys = workouts.map((w) => w.key);
  // Dias da semana seguem a renomeação; dias apontando para treino que não existe saem.
  let weekDays: Record<string, string> = {};
  for (const [day, wk] of Object.entries(base.weekDays ?? {})) {
    const k = renames.get(wk) ?? wk;
    if (k === "REST" || keys.includes(k)) weekDays[day] = k;
  }
  let carbCycle: Record<string, string> = {};
  for (const d of DAY_KEYS) if (base.carbCycle?.[d]) carbCycle[d] = normalizeCarb(base.carbCycle[d]);
  // Plano antigo (sem faixa da semana): monta A · descanso · B · descanso…
  if (Object.keys(weekDays).length === 0 && keys.length > 0) {
    const def = defaultBusyWeek(keys, { training: base.dietRule?.training ?? "base", rest: base.dietRule?.rest ?? "off" });
    weekDays = def.weekDays;
    if (Object.keys(carbCycle).length === 0) carbCycle = def.carbCycle;
  }
  const trainingDays = Object.values(weekDays).filter((k) => k && k !== "REST").length;
  return {
    ...base,
    workouts,
    periodization,
    weekDays,
    carbCycle,
    sessionsPerWeek: trainingDays > 0 ? Math.min(6, trainingDays) : base.sessionsPerWeek,
  };
}

/**
 * Semana sugerida para a Semana Corrida: treino em dias alternados
 * (seg · qua · sex), descanso nos outros. 1 treino: A A A; 2: A B A; 3: A B C.
 */
export function defaultBusyWeek(
  workoutKeys: string[],
  rule: { training: CarbLevel; rest: CarbLevel } = { training: "base", rest: "off" },
): { weekDays: Record<string, string>; carbCycle: Record<string, CarbLevel> } {
  const trainDays = ["seg", "qua", "sex"];
  const weekDays: Record<string, string> = {};
  const carbCycle: Record<string, CarbLevel> = {};
  let i = 0;
  for (const d of DAY_KEYS) {
    if (trainDays.includes(d) && workoutKeys.length > 0) {
      weekDays[d] = workoutKeys[i % workoutKeys.length];
      carbCycle[d] = rule.training;
      i++;
    } else {
      weekDays[d] = "REST";
      carbCycle[d] = rule.rest;
    }
  }
  return { weekDays, carbCycle };
}

/** Quantos dias de treino a semana do plano tem (aderência do coach). */
export function busyTrainingDays(p: Pick<BusyWeekPayload, "weekDays" | "sessionsPerWeek">): number {
  const n = Object.values(p.weekDays ?? {}).filter((k) => k && k !== "REST").length;
  return n > 0 ? n : p.sessionsPerWeek;
}

/** Copia os treinos do protocolo como ponto de partida da Semana Corrida. */
export function busyFromProtocolWorkouts(workouts: ProtocolPayload["workouts"]): BusyWeekPayload {
  const copy = JSON.parse(JSON.stringify(workouts ?? [])) as ProtocolPayload["workouts"];
  return normalizeBusyPayload({
    workouts: copy.map((w) => ({ ...w, invert: w.invert ?? { mode: "consecutive" } })),
    periodization: { enabled: false },
  });
}

// ── Limpeza defensiva do que vem do banco / de modelos / do editor ───────────

const asStr = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function sanitizeExercise(raw: unknown): Record<string, unknown> | null {
  if (!isObj(raw)) return null;
  const out: Record<string, unknown> = { ...raw };
  for (const k of ["name", "sets", "reps", "cadence", "rest", "notes"]) {
    if (k in out) out[k] = asStr(out[k]);
  }
  if ("gifKey" in out) {
    const g = asStr(out.gifKey);
    if (g) out.gifKey = g; else delete out.gifKey;
  }
  if ("groupId" in out) {
    const g = asStr(out.groupId);
    if (g) out.groupId = g; else delete out.groupId;
  }
  if ("audioPath" in out) {
    const a = asStr(out.audioPath);
    if (a) out.audioPath = a; else delete out.audioPath;
  }
  if ("__id" in out) {
    const id = asStr(out.__id);
    if (id) out.__id = id; else delete out.__id;
  }
  if ("substitute_notes" in out) {
    const src = out.substitute_notes;
    const clean: Record<string, string> = {};
    if (src && typeof src === "object" && !Array.isArray(src)) {
      for (const [k, v] of Object.entries(src as Record<string, unknown>)) { const t = asStr(v); if (k && t) clean[k] = t; }
    }
    if (Object.keys(clean).length) out.substitute_notes = clean; else delete out.substitute_notes;
  }
  out.allowed_substitutes = Array.isArray(out.allowed_substitutes)
    ? (out.allowed_substitutes as unknown[]).map(asStr).filter(Boolean)
    : [];
  if ("is_mobility" in out) out.is_mobility = out.is_mobility === true || out.is_mobility === "true";
  return out;
}

function sanitizeOverrides(raw: unknown): Record<string, Record<string, Record<string, string>>> {
  if (!isObj(raw)) return {};
  const out: Record<string, Record<string, Record<string, string>>> = {};
  for (const [week, byEx] of Object.entries(raw)) {
    if (!isObj(byEx)) continue;
    const next: Record<string, Record<string, string>> = {};
    for (const [slot, patch] of Object.entries(byEx)) {
      if (!isObj(patch)) continue;
      const clean: Record<string, string> = {};
      for (const k of ["exerciseId", "name", "sets", "reps", "cadence", "rest", "notes"]) {
        const v = asStr(patch[k]);
        if (v) clean[k] = v;
      }
      if (Object.keys(clean).length) next[slot] = clean;
    }
    if (Object.keys(next).length) out[week] = next;
  }
  return out;
}

/** Deixa o plano no formato esperado sem perder nada que dê para aproveitar. */
export function sanitizeBusyRaw(raw: unknown): Record<string, unknown> {
  const src = isObj(raw) ? raw : {};
  const out: Record<string, unknown> = { ...src };
  out.workouts = Array.isArray(src.workouts)
    ? (src.workouts as unknown[]).filter(isObj).map((w, i) => {
        const wo: Record<string, unknown> = { ...w };
        wo.key = asStr(w.key) || `${BUSY_KEY_PREFIX}${busyLetter(i)}`;
        wo.focus = asStr(w.focus);
        wo.exercises = Array.isArray(w.exercises)
          ? (w.exercises as unknown[]).map(sanitizeExercise).filter((e): e is Record<string, unknown> => !!e)
          : [];
        if ("invert" in wo) {
          if (!isObj(wo.invert)) delete wo.invert;
          else {
            const inv = wo.invert as Record<string, unknown>;
            const since = asStr(inv.since);
            wo.invert = { mode: asStr(inv.mode) || "off", ...(since ? { since } : {}) };
          }
        }
        return wo;
      })
    : [];
  if (isObj(src.periodization)) {
    const per: Record<string, unknown> = { ...src.periodization };
    per.enabled = per.enabled === true;
    if (!Array.isArray(per.weeks) || per.weeks.length !== 4) delete per.weeks;
    else per.weeks = (per.weeks as unknown[]).map((w) => {
      const o = isObj(w) ? w : {};
      return { label: asStr(o.label), sets: asStr(o.sets), reps: asStr(o.reps), rest: asStr(o.rest), cadence: asStr(o.cadence) };
    });
    per.overrides = sanitizeOverrides(per.overrides);
    out.periodization = per;
  } else {
    delete out.periodization;
  }
  for (const k of ["weekDays", "carbCycle"]) {
    if (isObj(src[k])) {
      out[k] = Object.fromEntries(Object.entries(src[k] as Record<string, unknown>).map(([d, v]) => [d, asStr(v)]).filter(([, v]) => v));
    } else delete out[k];
  }
  if ("restNotes" in out) out.restNotes = asStr(out.restNotes);
  if ("note" in out) out.note = asStr(out.note);
  return out;
}

/** Último recurso: aproveita treino por treino (nunca devolve vazio se havia treino válido). */
function parseBusyLeniently(clean: Record<string, unknown>): BusyWeekPayload {
  const base = BusyWeekPayloadSchema.parse({});
  const workouts = (Array.isArray(clean.workouts) ? clean.workouts : [])
    .map((w) => WorkoutDaySchema.safeParse(w))
    .filter((r) => r.success)
    .map((r) => (r as { data: BusyWeekPayload["workouts"][number] }).data);
  const per = PeriodizationSchema.safeParse(clean.periodization ?? {});
  const rest = BusyWeekPayloadSchema.safeParse({ ...clean, workouts: [], periodization: undefined });
  return {
    ...(rest.success ? rest.data : base),
    workouts,
    periodization: per.success ? per.data : base.periodization,
  };
}

/** Quantos treinos e exercícios com nome o plano tem (trava contra perda ao salvar). */
export function busyContentCount(raw: unknown): { workouts: number; exercises: number } {
  const ws = isObj(raw) && Array.isArray(raw.workouts) ? (raw.workouts as unknown[]).filter(isObj) : [];
  let exercises = 0;
  for (const w of ws) {
    const list = Array.isArray(w.exercises) ? (w.exercises as unknown[]) : [];
    exercises += list.filter((e) => isObj(e) && asStr(e.name).trim()).length;
  }
  return { workouts: ws.length, exercises };
}

/**
 * Normaliza para SALVAR: se a normalização perderia treino ou exercício,
 * recusa (melhor um erro na tela do que gravar o plano vazio).
 */
export function normalizeBusyForSave(raw: unknown): BusyWeekPayload {
  const out = normalizeBusyPayload(raw);
  assertNoContentLoss(busyContentCount(raw), busyContentCount(out));
  return out;
}

export function assertNoContentLoss(before: { workouts: number; exercises: number }, after: { workouts: number; exercises: number }) {
  if (after.workouts < before.workouts || after.exercises < before.exercises) {
    throw new Error("Não salvei para não perder exercícios: algum campo do treino veio num formato inválido. Me avise com um print.");
  }
}

/** Plano em branco para o coach começar (2 treinos, inversão em dias seguidos). */
export function emptyBusyPayload(kind: BusyKind): BusyWeekPayload {
  const names = kind === "upper_lower" ? ["Superiores (Upper)", "Inferiores (Lower)"] : ["Full Body A", "Full Body B"];
  return normalizeBusyPayload({
    workouts: names.map((focus, i) => ({
      key: `${BUSY_KEY_PREFIX}${busyLetter(i)}`,
      focus,
      exercises: [],
      invert: { mode: "consecutive" },
    })),
    periodization: { enabled: false },
  });
}

/**
 * O editor de treinos do coach trabalha com um ProtocolPayload; o plano usa só
 * treinos + periodização. Estas duas funções fazem a ponte sem perder nada.
 */
export function busyToEditorPayload(plan: BusyWeekPayload, base: ProtocolPayload): ProtocolPayload {
  return {
    ...base,
    workouts: plan.workouts,
    periodization: plan.periodization,
    weekDays: { ...plan.weekDays },
    carbCycle: { ...plan.carbCycle } as ProtocolPayload["carbCycle"],
    restNotes: plan.restNotes,
    cardio: [],
  };
}

export function editorToBusyPayload(editor: ProtocolPayload, plan: BusyWeekPayload): BusyWeekPayload {
  return normalizeBusyPayload({
    ...plan,
    workouts: editor.workouts,
    periodization: editor.periodization,
    weekDays: editor.weekDays,
    carbCycle: editor.carbCycle,
    restNotes: editor.restNotes,
  });
}

// ── Aluna: rotação e tipo do dia ─────────────────────────────────────────────

/** Próximo treino da rotação (A → B → C → A…), pela última sessão da Semana Corrida. */
export function nextBusyWorkoutKey(workoutKeys: string[], sessions: SessionMark[], today: Date = new Date()): string | null {
  if (workoutKeys.length === 0) return null;
  const todayKey = localDateKey(today);
  const busy = sessions
    .filter((s) => workoutKeys.includes(s.workout_key))
    .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime());
  // Treino já começado hoje continua sendo "o de hoje".
  const startedToday = busy.find((s) => localDateKey(new Date(s.started_at)) === todayKey);
  if (startedToday) return startedToday.workout_key;
  const last = busy[0];
  if (!last) return workoutKeys[0];
  const idx = workoutKeys.indexOf(last.workout_key);
  return workoutKeys[(idx + 1) % workoutKeys.length];
}

export type BusyDayType = "training" | "rest";

/**
 * Sugestão do tipo do dia na Semana Corrida:
 *  - já treinou hoje → treino;
 *  - treinou ontem → descanso (A · descanso · B · descanso);
 *  - senão → treino.
 * A aluna sempre pode trocar (a escolha dela vale só para hoje).
 */
export function suggestBusyDayType(sessions: SessionMark[], today: Date = new Date()): BusyDayType {
  const todayKey = localDateKey(today);
  if (sessions.some((s) => localDateKey(new Date(s.started_at)) === todayKey)) return "training";
  const y = localDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
  if (sessions.some((s) => localDateKey(new Date(s.started_at)) === y)) return "rest";
  return "training";
}

export function busyCarbFor(rule: BusyWeekPayload["dietRule"], dayType: BusyDayType): CarbLevel {
  return dayType === "training" ? rule.training : rule.rest;
}

// ── Rótulos ──────────────────────────────────────────────────────────────────

/** "Treino A" ou "Semana corrida A" a partir da chave salva na sessão. */
export function workoutKeyLabel(key: string | null | undefined): string {
  if (!key) return "Treino";
  if (isBusyKey(key)) return `Semana corrida ${key.slice(BUSY_KEY_PREFIX.length)}`;
  return `Treino ${key}`;
}

// ── Coach: aderência ─────────────────────────────────────────────────────────

/** Semana (segunda a domingo) em que a aluna usou a Semana Corrida. */
export function isBusyWeek(sessions: Array<{ workout_key?: string | null; started_at: string }>, weekStart: Date): boolean {
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 7);
  return sessions.some((s) => {
    if (!isBusyKey(s.workout_key)) return false;
    const t = new Date(s.started_at);
    return t >= weekStart && t < end;
  });
}

// ── Coach: status da cópia de cada aluna ─────────────────────────────────────

export interface AssignmentLite {
  plan_id: string | null;
  plan_synced_at: string | null;
  customized: boolean;
  enabled: boolean;
}

/** A cópia da aluna está atrás da versão atual do plano na biblioteca. */
export function isAssignmentOutdated(a: AssignmentLite, planUpdatedAt: string | null | undefined): boolean {
  if (!a.plan_id || !planUpdatedAt) return false;
  if (!a.plan_synced_at) return true;
  return new Date(planUpdatedAt).getTime() > new Date(a.plan_synced_at).getTime() + 1000;
}
