// src/lib/cadence.ts
//
// Cadência (tempo de execução) para o aluno: mostra curto ("2120") e explica
// na bolinha ⓘ com os números de verdade daquele exercício:
//   2120 → 2 s descendo o peso · 1 s parado com o peso embaixo ·
//          2 s subindo o peso · sem pausa em cima.
//
// Ordem padrão dos 4 números: descida (excêntrica) → pausa embaixo →
// subida (concêntrica) → pausa em cima. "X" = subir o mais rápido possível.
// "Descer o peso" vale para qualquer exercício: é a volta controlada da carga
// (na puxada e na remada, quando o braço volta à posição inicial).
//
// Aceita: "2120", "2-1-2-0", "2/1/2/0", "2 1 2 0", "21X0", "312" (3 números,
// sem a pausa em cima) e o formato em texto dos modelos de periodização
// ("1s conc / 2s exc", "2s excêntrica / 1s concêntrica").

export interface Cadence {
  /** Segundos de cada fase: "2", "10", "1,5", "1-2" (intervalo) ou "X". null = não informado. */
  down: string | null;
  bottom: string | null;
  up: string | null;
  top: string | null;
}

const PHASE = /^(\d{1,2}(?:[.,]\d)?|X)S?$/;

function deaccent(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function parseCadence(raw: unknown): Cadence | null {
  const s = deaccent(String(raw ?? "")).trim().toUpperCase().replace(/^(?:TEMPO|CADENCIA)\s*:?\s*/, "");
  if (!s) return null;

  // "2120", "21X0", "312"
  if (/^[0-9X]{3,4}$/.test(s)) {
    const c = s.split("");
    return { down: c[0], bottom: c[1], up: c[2], top: c[3] ?? null };
  }

  // "2-1-2-0", "2/1/2/0", "2 1 2 0", "2.1.2.0"
  const tokens = (/^[0-9X](\.[0-9X]){2,3}$/.test(s) ? s.split(".") : s.split(/[\s\-/:|;]+/)).filter(Boolean);
  if (tokens.length >= 3 && tokens.length <= 4 && tokens.every((t) => PHASE.test(t))) {
    const t = tokens.map((x) => x.replace(/S$/, ""));
    return { down: t[0], bottom: t[1], up: t[2], top: t[3] ?? null };
  }

  // "1s conc / 2s exc", "2s excentrica / 1s concentrica", "exc 3s"
  const num = String.raw`(\d{1,2}(?:[.,]\d)?(?:\s*(?:-|A|–)\s*\d{1,2}(?:[.,]\d)?)?)\s*(?:S|SEG|SEGUNDOS?)?`;
  const pick = (word: string) => {
    const before = s.match(new RegExp(`${num}\\s*(?:DE\\s+)?(?:${word})`));
    if (before) return before[1];
    const after = s.match(new RegExp(`(?:${word})[A-Z]*\\s*:?\\s*${num}`));
    return after ? after[1] : null;
  };
  const down = pick("EXC|DESC|NEGAT");
  const up = pick("CONC|SUB|POSIT");
  if (down || up) {
    const tidy = (v: string | null) => (v ? v.replace(/\s*(?:A|–)\s*/, "-").replace(/\s+/g, "") : null);
    // Sem pausa escrita no texto do modelo = sem pausa.
    return { down: tidy(down), bottom: down && up ? "0" : null, up: tidy(up), top: down && up ? "0" : null };
  }
  return null;
}

const isSingle = (v: string | null) => v !== null && /^(\d|X)$/.test(v);

/** Valor curto para o card ("2120"). Se não der para resumir em dígitos, devolve o texto do coach. */
export function formatCadence(raw: unknown): string {
  const text = String(raw ?? "").trim();
  const c = parseCadence(text);
  if (!c) return text;
  const phases = c.top === null ? [c.down, c.bottom, c.up] : [c.down, c.bottom, c.up, c.top];
  return phases.every(isSingle) ? phases.join("") : text;
}

const secs = (v: string) => (v.includes("-") ? v.replace("-", " a ") : v).replace(".", ",") + " s";

/** Explicação em frases curtas, com os números daquele exercício. */
export function explainCadence(raw: unknown): { lines: string[]; secondsPerRep: number | null } | null {
  const c = parseCadence(raw);
  if (!c) return null;
  const lines: string[] = [];
  if (c.down) lines.push(c.down === "X" ? "descendo o peso rápido, sem perder o controle" : `${secs(c.down)} descendo o peso`);
  if (c.bottom) lines.push(c.bottom === "0" ? "sem pausa embaixo" : c.bottom === "X" ? "só encosta embaixo e já sobe" : `${secs(c.bottom)} parado com o peso embaixo`);
  if (c.up) lines.push(c.up === "X" ? "subindo o peso o mais rápido que conseguir, com controle" : `${secs(c.up)} subindo o peso`);
  if (c.top) lines.push(c.top === "0" ? "sem pausa em cima" : c.top === "X" ? "só encosta em cima e já desce" : `${secs(c.top)} parado com o peso em cima`);

  const value = (v: string | null) => {
    if (!v) return 0;
    if (v === "X") return 1;
    const n = v.split("-").map((x) => parseFloat(x.replace(",", ".")));
    return n.length > 1 ? (n[0] + n[1]) / 2 : n[0];
  };
  const total = [c.down, c.bottom, c.up, c.top].reduce((a, v) => a + value(v), 0);
  const complete = c.down !== null && c.up !== null;
  return { lines, secondsPerRep: complete && total > 0 ? Math.round(total * 10) / 10 : null };
}

// ───────────────────────────── Cadências padrão ─────────────────────────────
//
// As três cadências da periodização (Força, Moderada/Técnica, Metabólica) e a observação curta que
// aparece embaixo da cadência para a aluna e para o coach. Fonte única: o construtor, as semanas da
// periodização e as telas da aluna leem daqui. Para mudar um texto, mude só aqui.

export type CadenceKind = "power" | "slow" | "fast";

/** Observação curta embaixo da cadência. */
export const CADENCE_NOTE: Record<CadenceKind, string> = {
  power: "Subida explosiva, descida controlada",
  slow: "Movimento mais lento",
  fast: "Movimento mais rápido",
};

/** O que cada tipo de movimento significa, em linguagem simples (para qualquer cadência dessa família). */
const CADENCE_MEANING: Record<CadenceKind, string> = {
  power: "Você desce o peso com controle e sobe com firmeza e rapidez.",
  slow: "O movimento é mais lento: o músculo fica mais tempo trabalhando em cada repetição. Capriche na técnica e não use impulso.",
  fast: "O movimento é mais ágil e contínuo, sem pausas. A repetição é rápida, mas você nunca perde o controle da carga.",
};

export interface CadenceProfile {
  key: "forca" | "tecnica" | "metabolica";
  /** Os 4 números, sem separador. */
  code: string;
  /** Nome da semana/fase. */
  name: string;
  kind: CadenceKind;
  note: string;
  /** Por que funciona bem, em linguagem para qualquer aluna. */
  why: string;
}

export const CADENCE_PROFILES: Record<CadenceProfile["key"], CadenceProfile> = {
  forca: {
    key: "forca",
    code: "2010",
    name: "Força",
    kind: "power",
    note: CADENCE_NOTE.power,
    why: "Descer em 2 segundos, com controle, mantém o corpo firme e estável. A subida firme e rápida (1 segundo) evita gastar energia à toa antes da parte mais importante, e isso permite levantar cargas maiores.",
  },
  tecnica: {
    key: "tecnica",
    code: "3110",
    name: "Moderada / Técnica",
    kind: "slow",
    note: CADENCE_NOTE.slow,
    why: "Descer devagar (3 segundos) e parar 1 segundo lá embaixo, onde o músculo está mais esticado, tira a ajuda do \"efeito mola\", aquele impulso que o corpo dá na virada. Assim o músculo trabalha de verdade, os pontos fracos aparecem e a técnica precisa ser bem feita.",
  },
  metabolica: {
    key: "metabolica",
    code: "1010",
    name: "Metabólica",
    kind: "fast",
    note: CADENCE_NOTE.fast,
    why: "Ritmo contínuo e dinâmico, sem pausas: o músculo fica trabalhando o tempo todo. Isso enche o músculo de sangue (o famoso pump) e faz o cansaço do músculo se acumular rápido, mesmo com cargas mais leves.",
  },
};

/** Na ordem em que aparecem nas opções e na periodização. */
export const CADENCE_PROFILE_LIST: CadenceProfile[] = [CADENCE_PROFILES.forca, CADENCE_PROFILES.tecnica, CADENCE_PROFILES.metabolica];

export interface CadenceInsight {
  kind: CadenceKind;
  note: string;
  /** Explicação em linguagem simples (específica nas três padrão, geral nas demais). */
  why: string;
  /** Preenchido só quando a cadência é uma das três padrão. */
  profile: CadenceProfile | null;
}

const phaseNumber = (v: string | null): number | null => (v === null ? 0 : v === "X" ? 1 : /^\d$/.test(v) ? Number(v) : null);

/**
 * Observação e explicação da cadência: as três padrão têm texto próprio; as outras são
 * classificadas pelos números (subida rápida com descida controlada e sem pausa = "explosiva";
 * repetição de até 2 s = "mais rápido"; de 5 s ou mais = "mais lento"). Entre uma coisa e outra, nada.
 */
export function cadenceInsight(raw: unknown): CadenceInsight | null {
  const c = parseCadence(raw);
  if (!c) return null;
  const code = formatCadence(raw);
  const profile = CADENCE_PROFILE_LIST.find((p) => p.code === code) ?? null;
  if (profile) return { kind: profile.kind, note: profile.note, why: profile.why, profile };

  const d = phaseNumber(c.down);
  const b = phaseNumber(c.bottom);
  const u = phaseNumber(c.up);
  const t = phaseNumber(c.top);
  if (d === null || b === null || u === null || t === null || c.down === null || c.up === null) return null; // intervalos ("1-2") e textos livres
  const total = d + b + u + t;

  let kind: CadenceKind | null = null;
  if (u <= 1 && d >= 2 && b === 0 && t === 0) kind = "power";
  else if (total <= 2) kind = "fast";
  else if (total >= 5) kind = "slow";
  return kind ? { kind, note: CADENCE_NOTE[kind], why: CADENCE_MEANING[kind], profile: null } : null;
}

/** Só a observação curta ("Movimento mais lento"), ou null. */
export function cadenceNote(raw: unknown): string | null {
  return cadenceInsight(raw)?.note ?? null;
}

// ───────────────────────────── "Como executar" resumido ─────────────────────────────

/** Uma frase de como executar cada tipo de movimento (vai logo abaixo dos passos, no balão). */
export const CADENCE_HOW: Record<CadenceKind, string> = {
  power: "Suba com força e rapidez; desça sempre no controle.",
  slow: "Sem pressa e sem impulso: o controle vem antes do peso.",
  fast: "Ritmo contínuo, sem parar entre as repetições.",
};

/**
 * Os passos da cadência numa frase só: "Desça em 2 s, suba em 1 s, sem pausas." /
 * "Desça em 3 s, pare 1 s embaixo, suba em 1 s." Null quando não dá para ler a cadência.
 */
export function cadenceQuickSteps(raw: unknown): string | null {
  const c = parseCadence(raw);
  if (!c || c.down === null || c.up === null) return null;
  const parts: string[] = [];
  parts.push(c.down === "X" ? "desça rápido, no controle" : `desça em ${secs(c.down)}`);
  const pauseBottom = c.bottom !== null && c.bottom !== "0";
  const pauseTop = c.top !== null && c.top !== "0";
  if (pauseBottom) parts.push(c.bottom === "X" ? "encoste embaixo" : `pare ${secs(c.bottom as string)} embaixo`);
  parts.push(c.up === "X" ? "suba o mais rápido que conseguir" : `suba em ${secs(c.up)}`);
  if (pauseTop) parts.push(c.top === "X" ? "encoste em cima" : `pare ${secs(c.top as string)} em cima`);
  if (!pauseBottom && !pauseTop) parts.push("sem pausas");
  const text = parts.join(", ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
