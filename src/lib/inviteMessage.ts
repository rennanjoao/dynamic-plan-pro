/**
 * Texto e link dos convites (botão "Convidar" do painel do coach).
 *
 * Um convite por pessoa: aluno, indicação de parceria, parceria ou coach.
 * As mensagens são curtas e em blocos (cabem na tela do WhatsApp) e sempre
 * ensinam a instalar o app no Android e no iPhone.
 */

export type InviteKind = "student" | "referral" | "partner" | "coach";

export function buildInviteLink(origin: string, code: string): string {
  return `${origin.replace(/\/$/, "")}/anamnesis?codigo=${encodeURIComponent(code)}`;
}

export function buildCoachInviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/register?invite=${encodeURIComponent(token)}`;
}

const INSTALL_BLOCK = [
  `📲 *Instale o app*`,
  `Android (Chrome): menu ⋮ → "Instalar app"`,
  `iPhone (Safari): Compartilhar ⬆️ → "Adicionar à Tela de Início"`,
];

const ANAMNESIS_BLOCK = [
  `📝 *Anamnese*`,
  `• Capriche nos detalhes (rotina, alimentação, treinos, lesões, objetivo): é a base do seu protocolo.`,
  `• Pode parar e continuar depois: fica salvo neste celular.`,
  `• Sem as fotos agora? Envie a ficha e mande as fotos depois pelo app.`,
];

function hello(name?: string): string {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first ? `Oi, ${first}!` : "Oi!";
}

export interface InviteMessageInput {
  kind?: InviteKind;
  /** Nome de quem recebe o convite. */
  studentName?: string;
  coachName?: string;
  /** Nome da parceira (indicação). */
  partnerName?: string;
  link: string;
  /** Código do aluno/parceria (não usado no convite de coach). */
  code?: string;
  /** Convite de coach: e-mail do login e validade. */
  email?: string;
  expiresInDays?: number;
}

export function buildInviteMessage(o: InviteMessageInput): string {
  const kind = o.kind ?? "student";
  const from = o.coachName ? ` com ${o.coachName}` : "";
  const codeHint = o.code ? ` (o código ${o.code} já vem preenchido)` : "";

  if (kind === "coach") {
    const days = o.expiresInDays && o.expiresInDays > 0 ? o.expiresInDays : 7;
    return [
      `${hello(o.studentName)} Seu acesso de coach à plataforma Elite Prime está pronto.`,
      ``,
      `1️⃣ Abra: ${o.link}`,
      `2️⃣ Crie sua senha${o.email ? ` (o login é o e-mail ${o.email})` : ""}`,
      `3️⃣ No painel, toque em "Convidar" para chamar seus alunos`,
      ``,
      `⏳ O link vale por ${days} dia${days === 1 ? "" : "s"} e só pode ser usado uma vez.`,
      ``,
      ...INSTALL_BLOCK,
      ``,
      `Qualquer dúvida, me chama!`,
    ].join("\n");
  }

  if (kind === "partner") {
    return [
      `${hello(o.studentName)} Seu convite de parceria${from} está pronto.`,
      ``,
      `1️⃣ Abra: ${o.link}${codeHint}`,
      `2️⃣ Crie seu login e preencha a anamnese`,
      `3️⃣ Depois do cadastro, o card *Parcerias* mostra suas indicações e comissões`,
      ``,
      ...ANAMNESIS_BLOCK,
      ``,
      ...INSTALL_BLOCK,
      ``,
      `Qualquer dúvida, me chama!`,
    ].join("\n");
  }

  const referral = kind === "referral" && o.partnerName?.trim()
    ? [`💛 Você veio por indicação da ${o.partnerName.trim().split(/\s+/)[0]}.`, ``]
    : [];
  return [
    `${hello(o.studentName)} Seu acesso ao acompanhamento${from} está pronto.`,
    ``,
    ...referral,
    `1️⃣ Abra: ${o.link}${codeHint}`,
    `2️⃣ Crie seu login e preencha a anamnese`,
    ``,
    ...ANAMNESIS_BLOCK,
    ``,
    ...INSTALL_BLOCK,
    ``,
    `Qualquer dúvida, me chama!`,
  ].join("\n");
}

/** Número para wa.me: só dígitos, com 55 quando vier sem DDI. Vazio → sem número. */
export function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return digits.length <= 11 ? `55${digits}` : digits;
}
