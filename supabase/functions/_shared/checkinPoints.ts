// Pontos que a IA tira do TEXTO LIVRE do check-in para o topo da tela do coach.
// Um ponto só vale se o trecho citado existir mesmo no que a aluna escreveu:
// assim a IA não inventa dificuldade. A gravidade não vem da IA (é regra fixa na tela).
// Sem imports de Deno: é testado pelo vitest.

export const POINT_FIELDS = [
  "dieta_dificuldade", "treino_dificuldade", "aerobico_obs", "compulsao_detalhes",
  "evento_relevante_desc", "observacoes", "aparencia_desc", "exame_obs",
  "protocolo_mudanca_desc", "protocolo_colaterais_desc",
] as const;

export const POINT_AREAS = ["saude", "treino", "dieta", "rotina"] as const;

export interface CheckinPoint {
  area: (typeof POINT_AREAS)[number];
  campo: (typeof POINT_FIELDS)[number];
  titulo: string;
  trecho: string;
}

const MAX_POINTS = 6;

export const normalizeQuote = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function sanitizePoints(raw: unknown, payload: unknown): CheckinPoint[] {
  if (!Array.isArray(raw) || !payload || typeof payload !== "object") return [];
  const answers = payload as Record<string, unknown>;
  const out: CheckinPoint[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_POINTS) break;
    const p = (item ?? {}) as Record<string, unknown>;
    const campo = String(p.campo ?? "") as CheckinPoint["campo"];
    const area = String(p.area ?? "") as CheckinPoint["area"];
    const titulo = String(p.titulo ?? "").trim().slice(0, 80);
    const trecho = String(p.trecho ?? "").trim().replace(/^["“]|["”]$/g, "").slice(0, 200);
    if (!POINT_FIELDS.includes(campo) || !POINT_AREAS.includes(area) || !titulo) continue;
    const quote = normalizeQuote(trecho);
    const source = typeof answers[campo] === "string" ? normalizeQuote(answers[campo] as string) : "";
    if (quote.length < 4 || !source.includes(quote)) continue;
    const key = `${campo}|${quote}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ area, campo, titulo, trecho });
  }
  return out;
}
