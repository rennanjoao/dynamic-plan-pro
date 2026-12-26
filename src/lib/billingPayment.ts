import { normalizeWhatsapp } from "@/lib/inviteMessage";
import { formatBRL, formatDay } from "@/lib/studentAccess";

/** Mensagem pronta para a aluna pedir o link de pagamento no cartão. */
export function cardLinkMessage(amount: number, dueDate: string | null): string {
  const due = dueDate ? `, vencimento ${formatDay(dueDate)}` : "";
  return `Oi! Preciso do link de pagamento para pagar minha mensalidade no cartão de crédito. Valor: ${formatBRL(Math.round(amount * 100))}${due}.`;
}

/** Link do WhatsApp do treinador com o pedido. null = sem número cadastrado. */
export function cardLinkWhatsappUrl(phone: string | null | undefined, amount: number, dueDate: string | null): string | null {
  const digits = normalizeWhatsapp(phone ?? "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(cardLinkMessage(amount, dueDate))}`;
}
