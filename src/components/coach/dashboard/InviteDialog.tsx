/**
 * InviteDialog — o ÚNICO lugar do site que gera convite.
 *
 * Tipos: aluno · indicação de parceria · parceria · coach (este só para admin).
 * Cada convite é de uso único (não existe mais código fixo do coach) e já sai
 * com o link, a mensagem pronta (com instalação do app) e o envio por WhatsApp.
 *
 * Backend: aluno/indicação/parceria → generate-access-code;
 *          coach → manage-trainers (generate-coach-invite, admin).
 */
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Handshake, Heart, Loader2, MessageCircle, UserCog, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { queryKeys } from "@/lib/queryKeys";
import { useCoachPartners, usePartnerDisplayNames } from "@/hooks/usePartnerships";
import {
  buildCoachInviteLink, buildInviteLink, buildInviteMessage, normalizeWhatsapp, type InviteKind,
} from "@/lib/inviteMessage";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const KINDS: { key: InviteKind; label: string; hint: string; icon: typeof UserPlus; adminOnly?: boolean }[] = [
  { key: "student", label: "Aluno", hint: "Código só para este aluno.", icon: UserPlus },
  { key: "referral", label: "Indicação", hint: "Aluno indicado por uma parceira: a indicação fica registrada para ela.", icon: Heart },
  { key: "partner", label: "Parceria", hint: "A pessoa vira sua aluna e parceira, com a comissão definida.", icon: Handshake },
  { key: "coach", label: "Coach", hint: "Link de cadastro de um novo coach (também vai por e-mail).", icon: UserCog, adminOnly: true },
];

interface Generated {
  kind: InviteKind;
  link: string;
  code?: string;
  email?: string;
  expiresInDays?: number;
  emailSent?: boolean;
}

export function InviteDialog({
  open, onOpenChange, coachId, coachName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  coachId: string;
  coachName?: string;
}) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<InviteKind>("student");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [commissionPct, setCommissionPct] = useState("10");
  const [email, setEmail] = useState("");
  const [days, setDays] = useState("7");
  const [lifetime, setLifetime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Generated | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const { data: partners = [] } = useCoachPartners(open ? coachId : null);
  const activePartners = useMemo(() => partners.filter((p) => p.status === "active"), [partners]);
  const partnerNames = usePartnerDisplayNames(open ? coachId : null);
  const partnerName = (id: string) => partnerNames.get(id) ?? "Parceira";

  useEffect(() => {
    if (!open) return;
    let alive = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth?.user?.id;
      if (!uid) return;
      const { data } = await supabase.rpc("has_role", { _user_id: uid, _role: "admin" });
      if (alive) setIsAdmin(data === true);
    })();
    return () => { alive = false; };
  }, [open]);

  const kinds = KINDS.filter((k) => !k.adminOnly || isAdmin);
  const current = KINDS.find((k) => k.key === kind)!;

  const reset = () => {
    setName(""); setPhone(""); setPartnerId(""); setCommissionPct("10");
    setEmail(""); setDays("7"); setLifetime(false); setResult(null);
  };

  const generate = async () => {
    if (kind === "referral" && !partnerId) { toast.error("Escolha a parceira que indicou."); return; }
    if (kind === "coach" && !EMAIL_RE.test(email.trim())) { toast.error("Informe o e-mail do coach (vira o login dele)."); return; }

    let commissionBp: number | null = null;
    if (kind === "partner") {
      const pct = Number(String(commissionPct).replace(",", "."));
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) { toast.error("Informe uma comissão entre 0 e 100%."); return; }
      commissionBp = Math.round(pct * 100);
    }

    setBusy(true);
    try {
      if (kind === "coach") {
        const expiresInDays = Math.min(90, Math.max(1, Number(days) || 7));
        const { data, error } = await supabase.functions.invoke("manage-trainers", {
          body: { action: "generate-coach-invite", email: email.trim(), expiresInDays, note: name.trim(), lifetime },
        });
        const r = data as { invite?: { token?: string }; inviteLink?: string; emailSent?: boolean; error?: string } | null;
        const token = r?.invite?.token;
        if (error || r?.error || !token) throw new Error(r?.error || "falha");
        setResult({
          kind, email: email.trim(), expiresInDays, emailSent: !!r?.emailSent,
          link: buildCoachInviteLink(window.location.origin, token),
        });
        return;
      }
      const { data, error } = await supabase.functions.invoke("generate-access-code", {
        body: {
          kind: kind === "partner" ? "partner" : "student",
          partnerId: kind === "referral" ? partnerId : null,
          commission_bp: commissionBp,
          note: name.trim() || null,
        },
      });
      const code = (data as { accessCode?: { code?: string } } | null)?.accessCode?.code;
      if (error || !code) throw new Error("falha");
      setResult({ kind, code, link: buildInviteLink(window.location.origin, code) });
      qc.invalidateQueries({ queryKey: queryKeys.coachAccessCodes(coachId) });
    } catch {
      toast.error("Não foi possível gerar o convite agora. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  const message = result
    ? buildInviteMessage({
        kind: result.kind,
        studentName: name,
        coachName,
        partnerName: result.kind === "referral" ? partnerNames.get(partnerId) : undefined,
        link: result.link,
        code: result.code,
        email: result.email,
        expiresInDays: result.expiresInDays,
      })
    : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Mensagem copiada: é só colar e enviar.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
    }
  };

  const whatsapp = () => {
    const url = `https://wa.me/${normalizeWhatsapp(phone)}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const nameLabel = kind === "coach" ? "Nome do coach (opcional)" : kind === "partner" ? "Nome da parceira (opcional)" : "Nome do aluno (opcional)";

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) { reset(); setKind("student"); } }}>
      <DialogContent className="sm:max-w-[480px] max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><UserPlus className="w-5 h-5 text-primary" /> Convidar</DialogTitle>
          <DialogDescription>Cada convite é único e já sai com a mensagem pronta para enviar.</DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="space-y-4">
            <div className={cn("grid gap-1.5", kinds.length === 4 ? "grid-cols-4" : "grid-cols-3")} role="radiogroup" aria-label="Tipo de convite">
              {kinds.map((k) => (
                <button
                  key={k.key}
                  type="button"
                  role="radio"
                  aria-checked={kind === k.key}
                  onClick={() => setKind(k.key)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[11px] font-semibold transition-colors",
                    kind === k.key ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  <k.icon className="w-4 h-4" />
                  {k.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground -mt-2">{current.hint}</p>

            {kind === "referral" && (
              <div className="space-y-1.5">
                <Label htmlFor="invite-partner">Parceira que indicou</Label>
                <select
                  id="invite-partner"
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-base md:text-sm"
                  value={partnerId}
                  onChange={(e) => setPartnerId(e.target.value)}
                >
                  <option value="">Selecione…</option>
                  {activePartners.map((p) => (
                    <option key={p.user_id} value={p.user_id}>{partnerName(p.user_id)}</option>
                  ))}
                </select>
                {activePartners.length === 0 && (
                  <p className="text-[11px] text-muted-foreground">Nenhuma parceira ativa ainda. Use "Parceria" para convidar uma.</p>
                )}
              </div>
            )}

            {kind === "partner" && (
              <div className="space-y-1.5">
                <Label htmlFor="invite-commission">Comissão da parceira</Label>
                <div className="flex items-center gap-2">
                  <Input id="invite-commission" type="number" min={0} max={100} step="0.5" value={commissionPct} onChange={(e) => setCommissionPct(e.target.value)} />
                  <span className="text-xs text-muted-foreground shrink-0">%</span>
                </div>
              </div>
            )}

            {kind === "coach" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="invite-email">E-mail do coach</Label>
                  <Input id="invite-email" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="coach@email.com" />
                  <p className="text-[11px] text-muted-foreground">Vira o login dele.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="invite-days">Link vale por</Label>
                    <div className="flex items-center gap-2">
                      <Input id="invite-days" type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} />
                      <span className="text-xs text-muted-foreground">dias</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border px-3">
                    <Label htmlFor="invite-lifetime" className="text-xs">Vitalício</Label>
                    <Switch id="invite-lifetime" checked={lifetime} onCheckedChange={setLifetime} />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground -mt-2">
                  {lifetime ? "Vitalício: a conta nasce sem cobrança da plataforma." : "A conta começa com 30 dias de teste."}
                </p>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="invite-name">{nameLabel}</Label>
              <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Maria Silva" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-phone">WhatsApp (opcional)</Label>
              <Input id="invite-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 91234-5678" />
            </div>
            <Button className="w-full" size="lg" onClick={generate} disabled={busy}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <current.icon className="w-4 h-4 mr-2" />}
              Gerar convite
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {result.code ? (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-center">
                <p className="text-xs text-muted-foreground">Código {result.kind === "partner" ? "de parceria" : "do aluno"}</p>
                <p className="text-2xl font-black tracking-widest text-primary" data-testid="invite-code">{result.code}</p>
              </div>
            ) : (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-center text-xs text-muted-foreground">
                Convite de coach para <strong className="text-foreground">{result.email}</strong>
                {result.emailSent ? " · também enviado por e-mail." : " · o e-mail não foi enviado: mande a mensagem abaixo."}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="invite-message">Mensagem</Label>
              <textarea
                id="invite-message"
                readOnly
                value={message}
                className="w-full min-h-[220px] rounded-md border border-input bg-background p-2 text-sm"
                onFocus={(e) => e.currentTarget.select()}
                data-testid="invite-message"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={copy}><Copy className="w-4 h-4 mr-2" /> Copiar</Button>
              <Button onClick={whatsapp} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <MessageCircle className="w-4 h-4 mr-2" /> WhatsApp
              </Button>
            </div>
            <Button variant="ghost" className="w-full" onClick={reset}>Gerar outro convite</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default InviteDialog;
