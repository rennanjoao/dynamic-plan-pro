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
