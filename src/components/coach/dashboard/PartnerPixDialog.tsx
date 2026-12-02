/**
 * PartnerPixDialog — pagar a comissão da parceira por PIX.
 *
 * Gera o PIX pronto (QR + copia e cola) com a chave dela e o valor a pagar.
 * O coach paga no app do banco e toca em "Já fiz o PIX" para marcar as
 * comissões como pagas. Sem chave cadastrada, o coach cadastra aqui mesmo.
 */
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { sb } from "@/integrations/supabase/untyped";
import { buildPixBrCode } from "@/lib/pixBrCode";
import { normalizePixKey } from "@/lib/partnerOverview";
import { formatCents } from "@/lib/studentPlans";
import type { PartnerProfile } from "@/hooks/usePartnerships";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const PIX_TYPES: { value: string; label: string; placeholder: string }[] = [
  { value: "cpf", label: "CPF", placeholder: "000.000.000-00" },
  { value: "phone", label: "Celular", placeholder: "(11) 91234-5678" },
  { value: "email", label: "E-mail", placeholder: "nome@email.com" },
  { value: "cnpj", label: "CNPJ", placeholder: "00.000.000/0000-00" },
  { value: "random", label: "Aleatória", placeholder: "chave aleatória" },
];

export function PartnerPixDialog({
  open, onOpenChange, partner, partnerName, amountCents, onMarkPaid, onPixSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  partner: PartnerProfile | null;
  partnerName: string;
  amountCents: number;
  onMarkPaid: () => Promise<void>;
  onPixSaved: () => void;
}) {
  const hasKey = !!partner?.pix_key?.trim();
  const [editingKey, setEditingKey] = useState(false);
  const [pixType, setPixType] = useState("cpf");
  const [pixKey, setPixKey] = useState("");
  const [holder, setHolder] = useState("");
  const [saving, setSaving] = useState(false);
  const [paying, setPaying] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !partner) return;
    setEditingKey(!partner.pix_key?.trim());
    setPixType(partner.pix_type ?? "cpf");
    setPixKey(partner.pix_key ?? "");
    setHolder(partner.pix_holder_name ?? partnerName);
    setCopied(false);
  }, [open, partner, partnerName]);

  const brcode = useMemo(() => {
    if (!partner?.pix_key?.trim() || amountCents <= 0) return "";
    try {
      return buildPixBrCode({
        pixKey: normalizePixKey(partner.pix_type, partner.pix_key),
        amount: amountCents / 100,
        merchantName: partner.pix_holder_name || partnerName,
        merchantCity: "BRASIL",
        txId: `COMISSAO${partner.user_id.replace(/-/g, "").slice(0, 12)}`,
        description: "Comissao parceria Elite Prime",
      });
    } catch {
      return "";
    }
  }, [partner, partnerName, amountCents]);

  useEffect(() => {
    if (!brcode) { setQr(null); return; }
    QRCode.toDataURL(brcode, { margin: 1, width: 220, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setQr(null));
  }, [brcode]);

  const saveKey = async () => {
    if (!partner) return;
    if (pixKey.trim().length < 3) { toast.error("Informe a chave PIX."); return; }
    setSaving(true);
    const { error } = await sb.rpc("set_partner_pix", {
      p_partner_id: partner.user_id,
      p_pix_type: pixType,
      p_pix_key: pixKey.trim(),
      p_holder_name: holder.trim(),
    });
    setSaving(false);
    if (error) { toast.error("Não foi possível salvar a chave PIX."); return; }
    toast.success("Chave PIX salva.");
    setEditingKey(false);
    onPixSaved();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(brcode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o código e copie manualmente.");
    }
  };

  const markPaid = async () => {
    setPaying(true);
    try { await onMarkPaid(); } finally { setPaying(false); }
  };

  const typeMeta = PIX_TYPES.find((t) => t.value === pixType) ?? PIX_TYPES[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px] max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Pagar {partnerName}</DialogTitle>
          <DialogDescription>
            Comissão a pagar: <strong className="text-foreground">{formatCents(amountCents)}</strong>
          </DialogDescription>
        </DialogHeader>

        {editingKey ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {hasKey ? "Corrija a chave PIX dela." : "Ela ainda não tem chave PIX cadastrada. Cadastre para gerar o pagamento."}
            </p>
            <div className="grid grid-cols-[120px_1fr] gap-2">
              <div className="space-y-1">
                <Label htmlFor="pix-type" className="text-xs">Tipo</Label>
                <Select value={pixType} onValueChange={setPixType}>
                  <SelectTrigger id="pix-type" className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PIX_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pix-key" className="text-xs">Chave</Label>
                <Input id="pix-key" className="h-9" value={pixKey} onChange={(e) => setPixKey(e.target.value)} placeholder={typeMeta.placeholder} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pix-holder" className="text-xs">Nome do titular</Label>
              <Input id="pix-holder" className="h-9" value={holder} onChange={(e) => setHolder(e.target.value)} />
            </div>
            <div className="flex gap-2">
              {hasKey && <Button variant="outline" className="flex-1" onClick={() => setEditingKey(false)}>Voltar</Button>}
              <Button className="flex-1" onClick={saveKey} disabled={saving}>
                {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Salvar chave
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 rounded-lg border border-border px-3 py-2">
              <div className="min-w-0 text-xs">
                <p className="text-muted-foreground">Chave PIX ({PIX_TYPES.find((t) => t.value === partner?.pix_type)?.label ?? "—"})</p>
                <p className="font-medium text-foreground truncate">{partner?.pix_key}</p>
                {partner?.pix_holder_name && <p className="text-muted-foreground truncate">{partner.pix_holder_name}</p>}
              </div>
              <Button size="sm" variant="ghost" className="h-8 gap-1 text-xs shrink-0" onClick={() => setEditingKey(true)}>
                <Pencil className="w-3 h-3" /> Corrigir
              </Button>
            </div>

            {amountCents <= 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Nada a pagar agora.</p>
            ) : (
              <>
                <div className="flex justify-center">
                  {qr
                    ? <img src={qr} alt="QR Code PIX da comissão" className="w-[200px] h-[200px] rounded-lg bg-white p-2" />
                    : <div className="w-[200px] h-[200px] rounded-lg bg-muted animate-pulse" aria-hidden="true" />}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pix-brcode" className="text-xs">PIX copia e cola</Label>
                  <div className="flex gap-2">
                    <Input id="pix-brcode" readOnly value={brcode} className="h-9 font-mono text-[11px]" onFocus={(e) => e.currentTarget.select()} />
                    <Button size="sm" variant="outline" className="h-9 gap-1.5 shrink-0" onClick={copy} disabled={!brcode}>
                      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? "Copiado" : "Copiar"}
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Abra o app do seu banco, pague e depois toque em "Já fiz o PIX".</p>
                </div>
                <Button className="w-full" onClick={markPaid} disabled={paying}>
                  {paying && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Já fiz o PIX: marcar {formatCents(amountCents)} como pago
                </Button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default PartnerPixDialog;
