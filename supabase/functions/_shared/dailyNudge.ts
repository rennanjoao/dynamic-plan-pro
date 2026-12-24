// Recado do dia ao aluno: frases fixas, sem IA (não gasta a cota e não manda
// dado nenhum para fora). Sem imports de Deno: é testado pelo vitest.
// Regra: falar só do plano de hoje e da constância — nunca de dor, saúde,
// peso, corpo ou aparência.

export interface NudgeInput {
  /** null = descanso; senão a letra do treino de hoje e o foco (se houver). */
  treino: { letra: string; foco: string | null } | null;
  treinouHoje: boolean;
  /** Data (AAAA-MM-DD) do último treino registrado. */
  ultimoTreino: string | null;
  /** Data de hoje (AAAA-MM-DD) no fuso do Brasil. */
  hoje: string;
  /** Algo fixo do aluno, só para variar a frase entre pessoas. */
  semente: string;
}

export const NUDGES = {
  feito: [
    "Treino de hoje registrado. Constância é isso!",
    "Feito! Mais um treino na conta.",
    "Você apareceu e fez. Ótimo trabalho hoje!",
    "Treino concluído. Agora é recuperar bem até o próximo.",
  ],
  descanso: [
    "Hoje é dia de descanso no seu plano. Aproveite sem culpa.",
    "Descanso também faz parte do treino. Até o próximo!",
    "Dia de pausa programada. Volte com vontade no próximo treino.",
    "Hoje não tem treino marcado: descanse e siga o plano.",
  ],
  treino: [
    "Hoje tem {treino}. Um passo de cada vez.",
    "Seu plano de hoje: {treino}. Bora?",
    "{Treino} te esperando. Começar já é meio caminho.",
    "Dia de {treino}. Constância vale mais que perfeição.",
  ],
  retorno: [
    "Que bom te ver! Hoje tem {treino}: recomece no seu ritmo.",
    "Voltar é o que importa. O plano de hoje é {treino}.",
    "Sem cobrança pelo que passou: hoje é {treino}.",
  ],
} as const;

/** Dias sem treino registrado a partir dos quais o tom é de retorno. */
export const RETURN_AFTER_DAYS = 6;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);

export function dailyNudge(i: NudgeInput): string {
  const gap = i.ultimoTreino ? dayNumber(i.hoje) - dayNumber(i.ultimoTreino) : 0;
  const kind = i.treinouHoje ? "feito" : !i.treino ? "descanso" : gap >= RETURN_AFTER_DAYS ? "retorno" : "treino";
  const list = NUDGES[kind];
  // Muda a cada dia (soma o número do dia) e entre pessoas (soma a semente).
  const phrase = list[(dayNumber(i.hoje) + hash(i.semente)) % list.length];
  const foco = i.treino?.foco?.trim();
  const treino = i.treino ? `treino ${i.treino.letra}${foco ? ` (${foco})` : ""}` : "";
  return phrase
    .replace("{treino}", treino)
    .replace("{Treino}", treino.charAt(0).toUpperCase() + treino.slice(1));
}
