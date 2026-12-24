/**
 * LGPD: o fornecedor de IA não recebe nomes. Antes de enviar, cada nome vira um
 * código ([ALUNO1], [ALUNO2]...); a resposta volta com o código e a tela troca
 * de volta pelo nome. A troca acontece só no aparelho de quem está usando.
 */

export interface NameAlias {
  token: string;
  /** O que aparece na tela no lugar do código. */
  display: string;
  /** Formas do nome que viram o código. */
  variants: { text: string; exactCase: boolean }[];
}

// Primeiros nomes que também são palavras comuns: só contam com inicial
// maiúscula, para "clara de ovo" não virar código.
const COMMON_WORDS = new Set([
  "bela", "branca", "clara", "dias", "esperanca", "flor", "franco", "gloria", "graca",
  "lima", "linda", "luz", "mel", "perola", "rosa", "sol", "vitoria",
]);

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const clean = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");

/**
 * `names`: nomes completos das pessoas cujos dados podem ir para a IA.
 * `useFirstName`: mostrar só o primeiro nome na resposta (o próprio aluno).
 */
export function buildNameAliases(
  names: Array<string | null | undefined>,
  opts: { useFirstName?: boolean } = {},
): NameAlias[] {
  const unique = new Map<string, string>();
  for (const n of names) {
    const c = clean(n ?? "");
    if (c.length >= 2 && fold(c) !== "aluno") unique.set(fold(c), c);
  }
  const people = [...unique.values()];
  const firstCount = new Map<string, number>();
  for (const p of people) {
    const f = fold(p.split(" ")[0]);
    firstCount.set(f, (firstCount.get(f) ?? 0) + 1);
  }

  const aliases: NameAlias[] = [];
  const shared = new Map<string, NameAlias>();
  people.forEach((full, i) => {
    const parts = full.split(" ");
    const first = parts[0];
    const last = parts[parts.length - 1];
    const variants: NameAlias["variants"] = [];
    const single = parts.length === 1;
    if (!single) {
      variants.push({ text: full, exactCase: false });
      if (parts.length > 2) variants.push({ text: `${first} ${last}`, exactCase: false });
    }
    const alias = { token: `[ALUNO${i + 1}]`, display: opts.useFirstName ? first : full, variants };
    aliases.push(alias);

    if (first.length < 3) return;
    const exactCase = COMMON_WORDS.has(fold(first));
    // Cadastro em minúsculas não pode fazer "clara de ovo" contar como nome.
    const firstVariant = { text: exactCase ? first.charAt(0).toUpperCase() + first.slice(1) : first, exactCase };
    if ((firstCount.get(fold(first)) ?? 0) === 1) {
      variants.push(firstVariant);
    } else if (!shared.has(fold(first))) {
      // Dois "Maria": o primeiro nome sozinho não aponta para nenhuma das duas.
      shared.set(fold(first), { token: `[NOME${shared.size + 1}]`, display: first, variants: [firstVariant] });
    }
  });
  return [...aliases, ...shared.values()];
}

const ACCENTS: Record<string, string> = {
  a: "[aáàâãä]", e: "[eéèêë]", i: "[iíìîï]", o: "[oóòôõö]", u: "[uúùûü]", c: "[cç]", n: "[nñ]",
};

function namePattern(text: string, exactCase: boolean): RegExp {
  const body = exactCase
    ? text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    : [...fold(text)].map((ch) => ACCENTS[ch] ?? ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("");
  // Sem lookbehind: iPhones antigos não entendem. O caractere de antes volta em $1.
  return new RegExp(`(^|[^\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, exactCase ? "gu" : "giu");
}

export function hideNames(text: string, aliases: NameAlias[]): string {
  if (!text || !aliases.length) return text;
  const rules = aliases
    .flatMap((a) => a.variants.map((v) => ({ ...v, token: a.token })))
    .sort((a, b) => b.text.length - a.text.length); // "Maria Souza" antes de "Maria"
  let out = text.normalize("NFC");
  for (const r of rules) out = out.replace(namePattern(r.text, r.exactCase), (_m, before: string) => `${before}${r.token}`);
  return out;
}

export function showNames(text: string, aliases: NameAlias[]): string {
  if (!text) return text;
  const byToken = new Map(aliases.map((a) => [a.token, a.display]));
  return text.replace(/\[(ALUNO|NOME)\s?(\d+)\]|\b(ALUNO|NOME)(\d+)\b/g, (_m, k1, n1, k2, n2) =>
    byToken.get(`[${k1 ?? k2}${n1 ?? n2}]`) ?? "o aluno");
}

/** Troca os nomes em todos os textos de um objeto (as chaves ficam como estão). */
export function maskDeep<T>(value: T, aliases: NameAlias[]): T {
  if (typeof value === "string") {
    const whole = fold(clean(value));
    // Campo que é só o nome (ex.: "name") vira código mesmo se for palavra comum.
    const exact = aliases.find((a) => a.token.startsWith("[ALUNO") && fold(a.display) === whole);
    return (exact ? exact.token : hideNames(value, aliases)) as T;
  }
  if (Array.isArray(value)) return value.map((v) => maskDeep(v, aliases)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskDeep(v, aliases)])) as T;
  }
  return value;
}

/** O que o assistente pode mandar ao servidor, já sem nomes, e como desfazer. */
export function prepareAssistantPayload(
  context: Record<string, unknown> | undefined,
  messages: { role: string; content: string }[],
): {
  athleteContext: Record<string, unknown> | undefined;
  messages: { role: string; content: string }[];
  aliases: NameAlias[];
} {
  const ctx = context ?? {};
  const { name, privateNames, ...rest } = ctx as { name?: string; privateNames?: string[]; isCoach?: boolean };
  const coach = !!(ctx as { isCoach?: boolean }).isCoach;
  const listed = (ctx as {
    coachContext?: {
      students?: { name?: string }[];
      recentCheckins?: { studentName?: string }[];
      openAlerts?: { studentName?: string }[];
    };
  }).coachContext;
  const aliases = coach
    ? buildNameAliases([
        ...(privateNames ?? []),
        ...(listed?.students ?? []).map((s) => s.name),
        ...(listed?.recentCheckins ?? []).map((s) => s.studentName),
        ...(listed?.openAlerts ?? []).map((s) => s.studentName),
      ])
    : buildNameAliases([name], { useFirstName: true });
  return {
    athleteContext: context ? maskDeep(rest as Record<string, unknown>, aliases) : undefined,
    messages: messages.map((m) => ({ ...m, content: hideNames(m.content, aliases) })),
    aliases,
  };
}
