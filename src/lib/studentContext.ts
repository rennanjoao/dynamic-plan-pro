// src/lib/studentContext.ts
//
// Faixa do aluno no topo do protocolo (auditoria de 21/11/2026, Pacote C):
// o essencial da anamnese e do último check-in à vista enquanto o coach
// monta o protocolo, sem abrir o painel da anamnese a cada aluno.

export interface StudentContext {
  goal: string | null;
  injuries: string | null;
  allergies: string | null;
  trainingDays: string | null;
  level: string | null;
  weightKg: number | null;
  /** De onde veio o peso: check-in mais recente ou anamnese. */
  weightSource: "checkin" | "anamnesis" | null;
  weightAt: string | null;
  /** Altura em cm (anamnese). */
  heightCm: number | null;
  /** Idade em anos completos (data de nascimento da anamnese). */
  ageYears: number | null;
  /** Sexo informado na anamnese. */
  sex: "M" | "F" | null;
  /** Tempo máximo por treino que o aluno disse ter (min), se der para ler. */
  sessionMinutes: number | null;
  lastCheckinAt: string | null;
  anamnesisAt: string | null;
  hasAnamnesis: boolean;
}

const NEGATIVE = /^(n[aã]o( tenho| possuo| uso| sei)?|nenhum[a]?|nada|sem|n\/?a|-+|\.)$/i;

/** Texto que diz algo de fato ("Não", "nenhuma", "-" não contam). */
export function meaningfulText(v: unknown): string | null {
  const t = String(v ?? "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (t.length <= 20 && NEGATIVE.test(t.replace(/[.!]+$/, ""))) return null;
  return t;
}

export function parseWeightKg(raw: unknown): number | null {
  if (typeof raw === "number" && isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const n = parseFloat(raw.replace(",", "."));
    return isFinite(n) && n > 0 ? n : null;
  }
  return null;
}

/** Altura em cm: aceita "170", "170 cm", "1,70" e "1.70 m". */
export function parseHeightCm(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : parseFloat(String(raw ?? "").replace(",", "."));
  if (!isFinite(n) || n <= 0) return null;
  const cm = n < 3 ? n * 100 : n;
  return cm >= 100 && cm <= 250 ? Math.round(cm) : null;
}

/** Idade completa a partir de "AAAA-MM-DD" (ou "DD/MM/AAAA"). */
export function ageFromBirth(raw: unknown, now: Date = new Date()): number | null {
  const t = String(raw ?? "").trim();
  let y: number, m: number, d: number;
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const br = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (iso) { y = +iso[1]; m = +iso[2]; d = +iso[3]; }
  else if (br) { y = +br[3]; m = +br[2]; d = +br[1]; }
  else return null;
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 10 && age <= 100 ? age : null;
}

/** "Tenho no máximo 60 minutos" → 60; "1h30" → 90; "1 hora" → 60. Vale o primeiro número. */
export function parseSessionMinutes(raw: unknown): number | null {
  const t = String(raw ?? "").toLowerCase().replace(",", ".");
  const m = t.match(/(\d+(?:\.\d+)?)\s*(h(?:ora)?s?\b|h(?=\d))?\s*(?:e\s*)?(\d{1,2}(?!\d))?/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const total = m[2] ? Math.round(n * 60 + (m[3] ? parseInt(m[3], 10) : 0)) : Math.round(n);
  return total >= 10 && total <= 300 ? total : null;
}

export function buildStudentContext(input: {
  anamnesis: { payload?: unknown; baseline_metrics?: unknown; submitted_at?: string | null; updated_at?: string | null } | null;
  lastCheckin: { submitted_at?: string | null; current_metrics?: unknown } | null;
}): StudentContext {
  const p = (input.anamnesis?.payload ?? {}) as Record<string, unknown>;
  const base = (input.anamnesis?.baseline_metrics ?? {}) as Record<string, unknown>;
  const ci = (input.lastCheckin?.current_metrics ?? {}) as Record<string, unknown>;
  const anamnesisAt = input.anamnesis ? (input.anamnesis.submitted_at || input.anamnesis.updated_at || null) : null;

  const ciWeight = parseWeightKg(ci.peso ?? ci.weight);
  const anaWeight = parseWeightKg(base.peso ?? base.weight ?? p.peso);
  const weightSource = ciWeight != null ? "checkin" : anaWeight != null ? "anamnesis" : null;

  return {
    goal: meaningfulText(p.meta_prioridade),
    injuries: meaningfulText(p.lesoes),
    allergies: meaningfulText(p.alergias),
    trainingDays: meaningfulText(p.dias_treino),
    level: meaningfulText(p.nivel_treino),
    weightKg: ciWeight ?? anaWeight,
    weightSource,
    weightAt: weightSource === "checkin" ? input.lastCheckin?.submitted_at ?? null : weightSource === "anamnesis" ? anamnesisAt : null,
    heightCm: parseHeightCm(base.altura ?? base.height ?? p.altura),
    ageYears: ageFromBirth(p.data_nasc),
    sex: p.gender === "M" || p.gender === "F" ? p.gender : null,
    sessionMinutes: parseSessionMinutes(p.duracao_sessao),
    lastCheckinAt: input.lastCheckin?.submitted_at ?? null,
    anamnesisAt,
    hasAnamnesis: !!input.anamnesis,
  };
}

/** "hoje", "ontem", "há 9 dias", "há 3 meses". */
export function relativeDays(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!isFinite(t)) return null;
  const days = Math.floor((now.getTime() - t) / 86_400_000);
  if (days <= 0) return "hoje";
  if (days === 1) return "ontem";
  if (days < 60) return `há ${days} dias`;
  const months = Math.round(days / 30);
  return `há ${months} meses`;
}
