/**
 * Forma de pagamento no aviso de mensalidade.
 *
 * PIX mostra a chave que o treinador cadastrou no Perfil; cartão abre o
 * WhatsApp dele com o pedido do link; com plano configurado há também o link
 * direto do plano (Mercado Pago). Nada aqui dá baixa: o link direto é
 * confirmado pelo webhook, o resto pelo treinador.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Link2, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fetchContractParty } from "@/lib/serviceContract";
import { cardLinkWhatsappUrl } from "@/lib/billingPayment";
import { formatBRL, formatDay } from "@/lib/studentAccess";

export interface BillingPaymentProps {
  userId: string;
  pixKey: string | null;
  amount: number;
  dueDate: string | null;
  /** O que dizer depois da chave PIX (muda conforme a tela). */
  pixHint?: string;
  /** Link direto do plano. Só vem quando a aluna tem plano configurado. */
  direct?: { busy: boolean; disabled?: boolean; onPay: () => void } | null;
}

const DEFAULT_PIX_HINT = 'Depois de pagar, toque em "Já efetuei o pagamento" para avisar seu treinador.';

export function BillingPayment({ userId, pixKey, amount, dueDate, pixHint = DEFAULT_PIX_HINT, direct }: BillingPaymentProps) {
  const [method, setMethod] = useState<"pix" | "card" | null>(null);
  const [copied, setCopied] = useState(false);
  const { data: whatsapp, isLoading } = useQuery({
    queryKey: ["my-coach-whatsapp", userId],
    enabled: method === "card",
    staleTime: 10 * 60_000,
    queryFn: async () => String((await fetchContractParty())?.whatsapp ?? "").replace(/\D/g, "") || null,
  });
  const cardUrl = cardLinkWhatsappUrl(whatsapp, amount, dueDate);

  const copyKey = async () => {
    if (!pixKey) return;
    try {
      await navigator.clipboard.writeText(pixKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não deu para copiar. Toque e segure na chave para copiar.");
    }
  };

  return (
    <div className="space-y-2 pt-1">
      <p className="text-sm text-foreground">
        <span className="font-semibold tabular-nums">{formatBRL(Math.round(amount * 100))}</span>
        {dueDate && <span className="text-muted-foreground">, vencimento {formatDay(dueDate)}</span>}
      </p>
      <p className="text-xs text-muted-foreground">Forma de pagamento</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Forma de pagamento">
        {([["pix", "PIX"], ["card", "Cartão de crédito"]] as const).map(([value, label]) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={method === value ? "default" : "outline"}
            aria-pressed={method === value}
            onClick={() => setMethod(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {method === "pix" && (
        pixKey ? (
          <div className="space-y-2 rounded-lg border border-border/60 bg-card/60 p-3">
            <p className="text-xs text-muted-foreground">Chave PIX</p>
            <p className="select-all break-all text-sm font-semibold text-foreground">{pixKey}</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void copyKey()}>
              {copied ? <Check className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? "Chave copiada" : "Copiar chave"}
            </Button>
            <p className="text-xs text-muted-foreground">{pixHint}</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Peça a chave PIX ao seu treinador.</p>
        )
      )}

      {method === "card" && !isLoading && (
        cardUrl ? (
          <Button asChild size="sm" className="w-full">
            <a href={cardUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-1.5 h-4 w-4" aria-hidden="true" /> Pedir link no WhatsApp
            </a>
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">Peça o link de pagamento ao seu treinador.</p>
        )
      )}

      {direct && (
        <div className="space-y-1">
          <Button type="button" size="sm" variant="outline" className="w-full" disabled={direct.busy || direct.disabled} onClick={direct.onPay}>
            {direct.busy
              ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
              : <Link2 className="mr-1.5 h-4 w-4" aria-hidden="true" />}
            Link direto do meu plano
          </Button>
          <p className="text-[11px] text-muted-foreground">Abre o Mercado Pago. A confirmação é automática.</p>
        </div>
      )}
    </div>
  );
}
