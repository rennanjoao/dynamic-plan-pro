/**
 * supplementPurchase.ts — regras de domínio dos "Suplementos prescritos":
 * tipo de aquisição (Manipulado / Pronto / Farmácia), leitura retrocompatível de
 * protocolos antigos, parser de fórmula manipulada e textos de cópia (WhatsApp).
 *
 * FONTE ÚNICA: `purchaseType` (não existe `sourceType`).
 *  - Gravação (editor): sempre 'manipulacao' | 'pronto' | 'farmacia'.
 *  - Leitura: 'manipulacao' → Manipulado · 'farmacia' → Farmácia · 'produtos_naturais' → Pronto ·
 *    'outros'/ausente → inferido (dose vazia + fórmula com "+", UI, mcg, sublingual, manipulad →
 *    Manipulado; senão Pronto). A inferência é só de exibição: nada é regravado até o coach salvar.
 */

export type SupplementKind = "manipulacao" | "pronto" | "farmacia";

export const SUPPLEMENT_KIND_ORDER: SupplementKind[] = ["manipulacao", "pronto", "farmacia"];

export const SUPPLEMENT_KIND_LABEL: Record<SupplementKind, string> = {
  manipulacao: "Manipulado",
  pronto: "Pronto",
  farmacia: "Farmácia",
};

export type PharmaceuticalForm = "capsula" | "sublingual" | "gotas" | "sache" | "po" | "outro";

export const PHARMACEUTICAL_FORMS: Array<{ value: PharmaceuticalForm; label: string }> = [
  { value: "capsula", label: "Cápsula" },
  { value: "sublingual", label: "Sublingual" },
  { value: "gotas", label: "Gotas" },
  { value: "sache", label: "Sachê" },
  { value: "po", label: "Pó" },
  { value: "outro", label: "Outro" },
];

export const SUPPLEMENT_GOAL_CHIPS = ["Imunidade", "Energia", "Sono", "Intestino", "Performance", "TPM / Humor"] as const;

/** Quantidades de cotação de 1 clique. */
export const QUOTE_QUANTITY_PRESETS = ["30 doses", "60 doses", "90 doses"] as const;

type AnySupp = {
  name?: unknown;
  dose?: unknown;
  timing?: unknown;
  mealRef?: unknown;
  notes?: unknown;
  purchaseType?: unknown;
  pharmaceuticalForm?: unknown;
  posology?: unknown;
  quoteQuantity?: unknown;
  studentAlias?: unknown;
  goals?: unknown;
  objective?: unknown;
  needsPurchase?: unknown;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export const NO_TIMING = "Sem horário";

/** Rótulo de horário como o aluno vê: sem "(jejum)", e "Outro"/vazio viram "Sem horário". */
export function normalizeTiming(raw: unknown): string {
  const t = str(raw);
  if (!t || /^outros?$/i.test(t)) return NO_TIMING;
  return t.replace(/\s*\(jejum\)\s*$/i, "");
}

/** Fórmula com cara de manipulação: vários ativos ("+") ou concentração/forma no texto. */
const MANIPULATED_PATTERN = /\+|\bui\b|\bmcg\b|sublingual|manipulad/i;

export function looksManipulated(name: unknown): boolean {
  return MANIPULATED_PATTERN.test(str(name));
}

/** Tipo efetivo para exibição/cópia (nunca devolve "outros"). */
export function resolveSupplementKind(s: AnySupp | null | undefined): SupplementKind {
  const t = str(s?.purchaseType);
  if (t === "manipulacao") return "manipulacao";
  if (t === "farmacia") return "farmacia";
  if (t === "pronto" || t === "produtos_naturais") return "pronto";
  // 'outros' ou ausente: só vira Manipulado quando a dose está vazia e o nome parece fórmula.
  return !str(s?.dose) && looksManipulated(s?.name) ? "manipulacao" : "pronto";
}

/** Valor que o editor grava: sempre um dos três. */
export function persistedPurchaseType(s: AnySupp | null | undefined): SupplementKind {
  return resolveSupplementKind(s);
}

// ─── Parser de fórmula ────────────────────────────────────────────────────────

/** Palavras que identificam cada forma farmacêutica num parêntese redundante. */
const FORM_WORDS: Record<Exclude<PharmaceuticalForm, "outro">, string> = {
  capsula: "c[aá]psulas?",
  sublingual: "sublinguais|sublingual",
  gotas: "gotas?",
  sache: "sach[eê]s?",
  po: "p[oó]",
};

/** "(Sublingual)", "(Obs: Sublingual)", "(Forma: sublingual)" — só quando o parêntese é APENAS a forma escolhida. */
function redundantFormParen(form: string): RegExp | null {
  const words = FORM_WORDS[form as keyof typeof FORM_WORDS];
  return words ? new RegExp(`\\(\\s*(?:obs\\.?\\s*:?\\s*)?(?:forma\\s*:?\\s*)?(?:${words})\\s*\\)`, "gi") : null;
}

/**
 * Divide a fórmula por "+" em ativos. Com forma farmacêutica já escolhida, remove o parêntese
 * redundante que só repete ESSA forma (ex.: "(Obs: Sublingual)" com Sublingual marcado). "(B12)" e
 * qualquer parêntese que diga outra coisa ficam intactos.
 */
export function parseFormulaActives(name: unknown, pharmaceuticalForm?: unknown): string[] {
  const redundant = redundantFormParen(str(pharmaceuticalForm));
  return str(name)
    .split("+")
    .map((part) => (redundant ? part.replace(redundant, " ") : part).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

// ─── Rótulos exibidos ao aluno ────────────────────────────────────────────────

const formLabel = (form: unknown): string => PHARMACEUTICAL_FORMS.find((f) => f.value === str(form))?.label ?? "";

/** "Sublingual • 1 dose" (manipulado) ou só a dose (pronto/farmácia). Sem "Outro". */
export function supplementUsageLine(s: AnySupp): string {
  if (resolveSupplementKind(s) === "manipulacao") {
    const form = str(s.pharmaceuticalForm) === "outro" ? "" : formLabel(s.pharmaceuticalForm);
    return [form, str(s.posology) || str(s.dose)].filter(Boolean).join(" • ");
  }
  return str(s.dose) || str(s.posology);
}

/** Momento para exibir/copiar: refeição vinculada, ou o horário — sem "(jejum)", "Outro" ou "Com refeição" solto. */
export function supplementTimingLabel(s: AnySupp): string {
  const meal = str(s.mealRef);
  if (meal) return meal;
  const t = normalizeTiming(s.timing);
  return t === NO_TIMING || /^com refei[cç][aã]o$/i.test(t) ? "" : t;
}

/** Objetivos: a escolha do coach (chips, mesmo vazia) vence; sem ela, cai no campo legado (exceto "outro"). */
export function supplementGoals(s: AnySupp): string[] {
  if (Array.isArray(s.goals)) return s.goals.filter((x): x is string => typeof x === "string" && x.trim() !== "");
  const LEGACY: Record<string, string> = {
    hipertrofia: "Hipertrofia", recuperacao: "Recuperação", emagrecimento: "Emagrecimento",
    performance: "Performance", saude_geral: "Saúde geral",
  };
  return LEGACY[str(s.objective)] ? [LEGACY[str(s.objective)]] : [];
}

// ─── Textos de cópia ──────────────────────────────────────────────────────────

/** Só itens marcados para compra (default true, inclusive itens antigos sem o campo). */
export function purchaseItems<T extends AnySupp>(supplements: T[] | null | undefined): T[] {
  return (Array.isArray(supplements) ? supplements : []).filter((s) => !!s && s.needsPurchase !== false && str(s.name) !== "");
}

export function groupByKind<T extends AnySupp>(supplements: T[] | null | undefined): Record<SupplementKind, T[]> {
  const out: Record<SupplementKind, T[]> = { manipulacao: [], pronto: [], farmacia: [] };
  for (const s of purchaseItems(supplements)) out[resolveSupplementKind(s)].push(s);
  return out;
}

export function buildManipulationQuote(items: AnySupp[]): string {
  const blocks = items.map((s, i) => {
    const form = str(s.pharmaceuticalForm) === "outro" ? "" : formLabel(s.pharmaceuticalForm);
    const qty = str(s.quoteQuantity);
    const title = `${i + 1}) Fórmula${form ? ` ${form}` : ""}${qty ? ` — ${qty}` : ""}`;
    const actives = parseFormulaActives(s.name, s.pharmaceuticalForm);
    const lines = [title, ...actives.map((a) => `- ${a}`)];
    // Só imprime a posologia quando existe (nunca usa o horário no lugar dela).
    const posology = str(s.posology) || str(s.dose);
    const when = supplementTimingLabel(s);
    if (posology) lines.push(`Posologia: ${posology}${when ? ` (${when})` : ""}`);
    return lines.join("\n");
  });
  return `Olá! Gostaria de orçamento para manipulação:\n\n${blocks.join("\n\n")}`;
}

export function buildPlainList(items: AnySupp[], title: string): string {
  const lines = items.map((s) => {
    const dose = str(s.dose) || str(s.posology);
    return `- ${str(s.name)}${dose ? ` — ${dose}` : ""}`;
  });
  return `${title}\n${lines.join("\n")}`;
}

export const COPY_BUTTONS: Record<SupplementKind, { button: string; toast: string }> = {
  manipulacao: { button: "Copiar Manipulação para Cotação", toast: "Fórmulas para cotação copiadas" },
  pronto: { button: "Copiar Suplementos Prontos", toast: "Lista de suplementos copiada" },
  farmacia: { button: "Copiar Farmácia", toast: "Lista da farmácia copiada" },
};

export function buildCopyText(kind: SupplementKind, items: AnySupp[]): string {
  if (kind === "manipulacao") return buildManipulationQuote(items);
  // Prontos e farmácia usam o mesmo formato enxuto de compra.
  return buildPlainList(items, "Lista de suplementos:");
}
