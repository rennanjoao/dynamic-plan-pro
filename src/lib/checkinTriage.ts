/**
 * Triagem do topo do check-in: o que o coach precisa ver primeiro.
 *
 * Regras fixas sobre as respostas (valem também para check-ins antigos).
 * A IA só dá um título melhor ao que a aluna escreveu (ver checkin-insight).
 *
 * Vermelho (definido pelo coach): pediu atenção, dor ou lesão, compulsão piorou,
 * colateral moderado/forte. O resto é amarelo.
 */
import { NEURO_SLIDERS } from "@/lib/anamnesisSchema";
import { parsePainLines, type PainReport } from "@/lib/painReport";

export type TriageSeverity = "alta" | "media";
export type TriageArea = "saude" | "treino" | "dieta" | "rotina";

export interface TriageItem {
  id: string;
  severity: TriageSeverity;
  area: TriageArea;
  title: string;
  /** Palavras da aluna. */
  quote?: string;
  /** Resposta do check-in para onde o clique leva. */
  field?: string;
}

export interface TriageFeelRow {
  exercise_name: string | null;
  felt: string;
}

/** Texto escrito fora do check-in: recado do treino ou aviso de dor. */
export interface TriageNote {
  date: string;
  text: string;
}

/** Nota gravada pelo próprio app quando um treino fica aberto. */
const SYSTEM_NOTE = /^Sessão abandonada/;
const MAX_NOTES = 4;

const shortDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};

export const TRIAGE_AREA_LABEL: Record<TriageArea, string> = {
  saude: "Saúde", treino: "Treino", dieta: "Dieta", rotina: "Rotina",
};

/** Campos de texto livre do check-in. */
export const TRIAGE_TEXT_FIELDS = [
  "evento_relevante_desc", "treino_dificuldade", "aerobico_obs", "dieta_dificuldade",
  "compulsao_detalhes", "protocolo_mudanca_desc", "protocolo_colaterais_desc",
  "exame_obs", "aparencia_desc", "observacoes",
] as const;

const FIELD_AREA: Record<string, TriageArea> = {
  evento_relevante_desc: "saude", treino_dificuldade: "treino", aerobico_obs: "treino",
  dieta_dificuldade: "dieta", compulsao_detalhes: "dieta", protocolo_mudanca_desc: "saude",
  protocolo_colaterais_desc: "saude", exame_obs: "saude", aparencia_desc: "rotina",
  observacoes: "rotina",
};

const AREA_ORDER: Record<TriageArea, number> = { saude: 0, treino: 1, dieta: 2, rotina: 3 };

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const PAIN = /\b(dor|dores|dolorid[oa]s?|doi|doendo|doeu|lesao|lesoes|lesionei|lesionad[oa]|machuquei|machucad[oa]|torci|torcao|tendinite|bursite|hernia|fratura|cirurgia|inflamad[oa]|inflamacao|fisgada)\b/g;
const NEGATED = /(\bsem|\bnenhuma?|\bzero|\bnada de|\bnao (sinto|senti|tenho|tive|teve|houve|estou com|to com)( mais| nenhuma)?)\s*$/;
const REGIONS: Array<[RegExp, string]> = [
  [/\blombar\b/, "lombar"], [/\b(coluna|costas)\b/, "costas"], [/\bjoelhos?\b/, "joelho"],
  [/\bombros?\b/, "ombro"], [/\bquadril\b/, "quadril"], [/\btornozelos?\b/, "tornozelo"],
  [/\b(punhos?|pulsos?)\b/, "punho"], [/\bcotovelos?\b/, "cotovelo"],
  [/\b(pescoco|cervical)\b/, "pescoço"], [/\bpanturrilhas?\b/, "panturrilha"],
  [/\bvirilha\b/, "virilha"], [/\bpes?\b/, "pé"], [/\bcabeca\b/, "cabeça"],
];

/** Fala de dor ou lesão (ignora "sem dor", "não sinto dor"…). */
export function mentionsPain(text: string): boolean {
  const t = norm(text);
  for (const m of t.matchAll(PAIN)) {
    if (!NEGATED.test(t.slice(0, m.index))) return true;
  }
  return false;
}

/** "não", "nenhuma", "tudo certo": resposta sem conteúdo. */
const EMPTY_ANSWER = /^(nao|nenhum[a]?|nada|sem|-+|n\/?a|ok|normal|tranquilo|tudo (ok|certo|bem|tranquilo)|nenhuma dificuldade|(nao|n) (tive|teve|ha|houve)( nenhuma)?( dificuldade)?|sem (dificuldades?|problemas?))?[\s.!,]*$/;

export function answerText(payload: Record<string, unknown> | null | undefined, key: string): string {
  const v = payload?.[key];
  if (typeof v !== "string") return "";
  return EMPTY_ANSWER.test(norm(v)) ? "" : v.trim();
}

const sentences = (text: string) => text.split(/(?<=[.!?;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const clip = (s: string, max = 160) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

interface AiPoint { area: TriageArea; campo: string; titulo: string; trecho: string }

/** Pontos da IA cujo trecho existe mesmo na resposta (conferência repetida na tela). */
function validAiPoints(raw: unknown, payload: Record<string, unknown>): AiPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((p): p is AiPoint => {
    if (!p || typeof p !== "object") return false;
    const { area, campo, titulo, trecho } = p as AiPoint;
    return typeof titulo === "string" && typeof trecho === "string" && typeof campo === "string"
      && area in AREA_ORDER && norm(answerText(payload, campo)).includes(norm(trecho)) && !!norm(trecho);
  });
}

export function buildCheckinTriage(input: {
  payload: Record<string, unknown> | null | undefined;
  previousPayload?: Record<string, unknown> | null;
  aiPoints?: unknown;
  /** Respostas de "onde você sentiu" desde o check-in anterior. */
  feel?: TriageFeelRow[];
  /** Recados do fim do treino desde o check-in anterior. */
  notes?: TriageNote[];
  /** Avisos de "Senti dor" que chegaram no sino. */
  painAlerts?: TriageNote[];
}): TriageItem[] {
  const payload = input.payload;
  if (!payload) return [];
  const items: TriageItem[] = [];
  const add = (severity: TriageSeverity, area: TriageArea, title: string, field?: string, quote?: string) =>
    items.push({ id: `${field ?? "extra"}-${items.length}`, severity, area, title, field, quote: quote ? clip(quote) : undefined });
  const is = (key: string, ...values: string[]) => values.includes(String(payload[key] ?? ""));

  // Campos cujo texto já aparece dentro de um item de regra.
  const used = new Set<string>();
  const withText = (key: string) => {
    const t = answerText(payload, key);
    if (t) used.add(key);
    return t || undefined;
  };

  if (is("atencao_urgente", "Sim")) add("alta", "saude", "Pediu atenção prioritária", "atencao_urgente");
  if (is("compulsao_estado", "Piorou")) add("alta", "dieta", "Compulsão alimentar piorou", "compulsao_estado", withText("compulsao_detalhes"));
  if (is("protocolo_colaterais", "Moderado/Forte")) add("alta", "saude", "Colateral moderado ou forte", "protocolo_colaterais", withText("protocolo_colaterais_desc"));
  if (is("sono_como_acorda", "Com dor")) add("alta", "saude", "Acorda com dor", "sono_como_acorda");

  // Dor ou lesão escrita em qualquer resposta de texto.
  const painRest = new Map<string, string>();
  for (const key of TRIAGE_TEXT_FIELDS) {
    if (used.has(key)) continue;
    const text = answerText(payload, key);
    if (!text) continue;
    const parts = sentences(text);
    const painful = parts.filter(mentionsPain);
    if (!painful.length) continue;
    const region = REGIONS.find(([re]) => re.test(norm(painful.join(" "))))?.[1];
    add("alta", FIELD_AREA[key] === "treino" ? "treino" : "saude", region ? `Relata dor ou lesão: ${region}` : "Relata dor ou lesão", key, painful.join(" "));
    painRest.set(key, parts.filter((p) => !painful.includes(p)).join(" "));
  }

  if (is("evento_relevante", "Sim") && !painRest.has("evento_relevante_desc")) {
    add("media", "saude", "Aconteceu algo relevante", "evento_relevante_desc", withText("evento_relevante_desc"));
  }
  if (is("protocolo_colaterais", "Leve")) add("media", "saude", "Colateral leve", "protocolo_colaterais", withText("protocolo_colaterais_desc"));
  if (is("protocolo_adesao", "Não segui")) add("media", "saude", "Não seguiu suplementação/protocolo", "protocolo_adesao");
  if (is("protocolo_mudanca", "Sim")) add("media", "saude", "Mudou o protocolo", "protocolo_mudanca", withText("protocolo_mudanca_desc"));
  if (is("ciclo_menstrual", "Atrasado/Irregular", "Ausente")) add("media", "saude", `Ciclo menstrual: ${String(payload.ciclo_menstrual).toLowerCase()}`, "ciclo_menstrual");
  if (is("int_cons", "Preso", "Solto", "Irregular") || is("int_freq", "< 1x dia")) {
    const how = is("int_cons", "Preso", "Solto", "Irregular") ? String(payload.int_cons).toLowerCase() : "menos de 1x por dia";
    add("media", "saude", `Intestino: ${how}`, is("int_cons", "Preso", "Solto", "Irregular") ? "int_cons" : "int_freq");
  }

  if (is("treino_falta", "2+ dias")) add("media", "treino", "Faltou 2 ou mais treinos", "treino_falta");
  if (is("treino_perf", "Ruim")) add("media", "treino", "Desempenho ruim nos treinos", "treino_perf");
  if (is("aerobico_orientacoes", "Não") && !painRest.has("aerobico_obs")) add("media", "treino", "Não conseguiu fazer o aeróbico", "aerobico_orientacoes", withText("aerobico_obs"));

  const byMeal = Array.isArray(payload.refeicoes_dificuldade)
    ? (payload.refeicoes_dificuldade as unknown[]).filter((v): v is string => typeof v === "string")
    : [];
  if (byMeal.length) add("media", "dieta", "Dificuldade marcada em refeição", "refeicoes_dificuldade", byMeal.join(" · "));
  if (is("dieta_adesao", "Desvios")) add("media", "dieta", is("refeicoes_fora", "3+") ? "Desvios na dieta · 3+ refeições fora" : "Desvios na dieta", "dieta_adesao");
  else if (is("refeicoes_fora", "3+")) add("media", "dieta", "3 ou mais refeições fora do plano", "refeicoes_fora");
  if (is("carbo_sensacao", "Pior")) add("media", "dieta", "Sentiu-se pior com carboidrato alto", "carbo_sensacao");

  const poorSleep = is("sono_disp", "Ruim");
  const wakes = is("sono_acorda", "2x+");
  if (poorSleep || wakes) add("media", "rotina", [poorSleep && "Sono ruim", wakes && "acorda 2x ou mais"].filter(Boolean).join(" · ").replace(/^a/, "A"), poorSleep ? "sono_disp" : "sono_acorda");
  if (is("stress", "Alto")) add("media", "rotina", "Estresse alto", "stress");
  if (is("humor_geral", "Cansado") || is("sono_como_acorda", "Cansado")) add("media", "rotina", "Cansaço / pouca energia", is("humor_geral", "Cansado") ? "humor_geral" : "sono_como_acorda");
  if (is("aparencia", "Piorou")) add("media", "rotina", "Percebe piora no espelho", "aparencia", withText("aparencia_desc"));
  if (is("meta_ainda_valida", "Mudou")) add("media", "rotina", "A meta dela mudou", "meta_ainda_valida");
  if (is("agua", "≤2L")) add("media", "dieta", "Pouca água (até 2L)", "agua");

  // Notas 0–10: muito baixas ou queda grande desde o check-in anterior.
  const low: string[] = [];
  let lowField: string | undefined;
  for (const s of NEURO_SLIDERS) {
    const cur = Number(payload[s.key]);
    if (payload[s.key] === undefined || payload[s.key] === "" || !Number.isFinite(cur)) continue;
    const prevRaw = input.previousPayload?.[s.key];
    const prev = prevRaw === undefined || prevRaw === "" ? NaN : Number(prevRaw);
    if (cur <= 3 || prev - cur >= 3) {
      low.push(Number.isFinite(prev) && prev !== cur ? `${s.label} ${prev}→${cur}` : `${s.label} ${cur}/10`);
      lowField ??= s.key;
    }
  }
  if (low.length) add("media", "rotina", "Notas baixas em como se sente", lowField, low.join(" · "));

  const lower = new Map<string, number>();
  for (const f of input.feel ?? []) {
    if (f.felt !== "lombar") continue;
    const name = f.exercise_name?.trim() || "exercício de glúteo";
    lower.set(name, (lower.get(name) ?? 0) + 1);
  }
  for (const [name, n] of lower) {
    if (n >= 2) add("media", "treino", `Sentiu mais a lombar em ${name} (${n}×)`);
  }

  // Dor avisada durante o treino (sino e anotação do treino, sem repetir).
  const pinned = new Set<string>();
  const painDays = new Map<string, { report: PainReport; days: Set<string>; strong: boolean }>();
  const plainNotes: TriageNote[] = [];
  const addPain = (report: PainReport, date: string) => {
    const key = `${norm(report.exercise)}|${norm(report.region)}`;
    const cur = painDays.get(key) ?? { report, days: new Set<string>(), strong: false };
    cur.days.add(shortDay(date));
    cur.strong = cur.strong || report.level === "forte";
    painDays.set(key, cur);
  };
  for (const alert of input.painAlerts ?? []) {
    for (const report of parsePainLines(alert.text).pain) addPain(report, alert.date);
  }
  for (const note of input.notes ?? []) {
    const { pain, rest } = parsePainLines(note.text);
    for (const report of pain) addPain(report, note.date);
    if (rest && !SYSTEM_NOTE.test(rest)) plainNotes.push({ date: note.date, text: rest });
  }
  for (const { report, days, strong } of painDays.values()) {
    add("alta", "treino", `Dor no treino${strong ? " (forte)" : ""}: ${report.region} em ${report.exercise} · ${[...days].join(", ")}`);
    pinned.add(items[items.length - 1].id);
  }
  plainNotes
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_NOTES)
    .forEach((note) => {
      const painful = mentionsPain(note.text);
      add(painful ? "alta" : "media", "treino", `${painful ? "Fala de dor no recado do treino" : "Recado do treino"} · ${shortDay(note.date)}`, undefined, note.text);
    });

  // Texto livre que ainda não apareceu: título da IA quando houver, senão o próprio texto.
  const ai = validAiPoints(input.aiPoints, payload);
  for (const key of TRIAGE_TEXT_FIELDS) {
    const points = ai.filter((p) => p.campo === key);
    if (painRest.has(key)) {
      const painItem = items.find((i) => i.field === key && i.severity === "alta")!;
      const painPoint = points.find((p) => mentionsPain(p.trecho));
      if (painPoint) painItem.title = painPoint.titulo;
      const rest = points.filter((p) => !mentionsPain(p.trecho));
      for (const p of rest) add("media", p.area, p.titulo, key, p.trecho);
      if (!rest.length && painRest.get(key)) add("media", FIELD_AREA[key], fallbackTitle(key), key, painRest.get(key));
      continue;
    }
    if (used.has(key)) continue;
    const text = answerText(payload, key);
    if (!text) continue;
    if (points.length) for (const p of points) add("media", p.area, p.titulo, key, p.trecho);
    else add("media", FIELD_AREA[key], fallbackTitle(key), key, text);
  }

  return items
    .map((item, order) => ({ item, order }))
    .sort((a, b) =>
      // O pedido direto de atenção é sempre o primeiro.
      Number(b.item.field === "atencao_urgente") - Number(a.item.field === "atencao_urgente")
      // Depois, dor avisada durante o treino.
      || Number(pinned.has(b.item.id)) - Number(pinned.has(a.item.id))
      || (a.item.severity === b.item.severity ? 0 : a.item.severity === "alta" ? -1 : 1)
      // Dentro da mesma cor, o que ela ESCREVEU vem antes das marcações simples.
      || Number(!a.item.quote) - Number(!b.item.quote)
      || AREA_ORDER[a.item.area] - AREA_ORDER[b.item.area]
      || a.order - b.order)
    .map(({ item }) => item);
}

function fallbackTitle(key: string): string {
  const titles: Record<string, string> = {
    evento_relevante_desc: "Aconteceu algo relevante",
    treino_dificuldade: "Dificuldade no treino",
    aerobico_obs: "Dificuldade no aeróbico",
    dieta_dificuldade: "Dificuldade na dieta",
    compulsao_detalhes: "Sobre a compulsão",
    protocolo_mudanca_desc: "Mudança no protocolo",
    protocolo_colaterais_desc: "Sobre o colateral",
    exame_obs: "Exame ou orientação médica",
    aparencia_desc: "O que percebeu no corpo",
    observacoes: "Recado dela",
  };
  return titles[key] ?? "Observação";
}
