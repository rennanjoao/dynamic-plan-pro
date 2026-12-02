/**
 * PartnersTab — Parcerias do coach.
 *
 * Uma caixa por parceira: quantos alunos ela indicou, quanto recebe por
 * aluno, quem está fora da regra (plano que não gera comissão, ex.: mensal),
 * quanto falta pagar e o botão para pagar por PIX. A regra da comissão mora
 * no banco e em "Meus Planos" (cada plano diz se gera comissão).
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Check, ChevronDown, Copy, Heart, Percent, QrCode, Users, Wallet, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { sb } from "@/integrations/supabase/untyped";
import { queryKeys } from "@/lib/queryKeys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "@/hooks/use-toast";
import { useConfirm } from "@/components/ConfirmProvider";
import { formatCents } from "@/lib/studentPlans";
import { formatRateBp } from "@/lib/partnerPricing";
import { summarizePartners, type PartnerSummary, type ReferralState } from "@/lib/partnerOverview";
import {
  useCoachAccessCodes,
  useCoachAttributions,
  useCoachPartners,
  usePartnerCommissions,
  usePartnerDisplayNames,
} from "@/hooks/usePartnerships";
import { useCoachSubscriptions, useStudentPlanCatalog } from "@/hooks/useStudentPlans";
import { PartnerPixDialog } from "./PartnerPixDialog";
import { cn } from "@/lib/utils";

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-amber-500/10 text-amber-500 border-amber-500/30",
  approved: "bg-sky-500/10 text-sky-500 border-sky-500/30",
  paid: "bg-emerald-500/10 text-emerald-500 border-emerald-500/30",
  canceled: "bg-muted text-muted-foreground border-border",
};

const REFERRAL_LABEL: Record<ReferralState, { label: string; className: string }> = {
  to_pay: { label: "A pagar", className: "bg-amber-500/10 text-amber-600 border-amber-500/30 dark:text-amber-400" },
  paid: { label: "Paga", className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30 dark:text-emerald-400" },
  waiting: { label: "Aguardando pagamento", className: "bg-sky-500/10 text-sky-600 border-sky-500/30 dark:text-sky-400" },
  out_of_rule: { label: "Fora da comissão", className: "bg-muted text-muted-foreground border-border" },
  canceled: { label: "Cancelada", className: "bg-muted text-muted-foreground border-border line-through" },
};

export function PartnersTab({ coachId }: { coachId: string | null }) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: partners = [], isLoading } = useCoachPartners(coachId);
  const { data: codes = [] } = useCoachAccessCodes(coachId);
  const { data: commissions = [] } = usePartnerCommissions({ coachId });
  const { data: attributions = [] } = useCoachAttributions(coachId);
  const { data: subscriptions = [] } = useCoachSubscriptions(coachId);
  const { data: plans = [] } = useStudentPlanCatalog(coachId);
  const partnerName = usePartnerDisplayNames(coachId);

  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const [payFor, setPayFor] = useState<string | null>(null);

  // Nomes de quem foi indicado e de quem usou cada código.
  const nameIds = useMemo(
    () => Array.from(new Set([
      ...attributions.map((a) => a.student_id),
      ...(codes.map((c) => c.student_id).filter(Boolean) as string[]),
    ])).sort(),
    [attributions, codes],
  );
  const { data: studentNames = {} } = useQuery({
    queryKey: ["coach-partner-student-names", nameIds.join(",")],
    queryFn: async (): Promise<Record<string, string>> => {
      if (nameIds.length === 0) return {};
      const { data } = await supabase.from("student_profiles").select("user_id, full_name").in("user_id", nameIds);
      const map: Record<string, string> = {};
      (data ?? []).forEach((r) => { if (r.full_name) map[r.user_id] = r.full_name; });
      return map;
    },
    enabled: nameIds.length > 0,
  });

  const summaries: PartnerSummary[] = useMemo(
    () => coachId
      ? summarizePartners({ coachId, partners, attributions, commissions, subscriptions, plans, studentNames })
      : [],
    [coachId, partners, attributions, commissions, subscriptions, plans, studentNames],
  );

  const totals = useMemo(() => summaries.reduce(
    (acc, s) => ({
      referred: acc.referred + s.counts.total,
      toPay: acc.toPay + s.toPayCents,
      paid: acc.paid + s.paidCents,
    }),
    { referred: 0, toPay: 0, paid: 0 },
  ), [summaries]);

  const commissionPlans = plans
    .filter((p) => p.is_active && p.partner_commission && (p.coach_id === coachId || !plans.some((q) => q.coach_id === coachId)))
    .map((p) => p.name);

  const refreshCommissions = () => {
    qc.invalidateQueries({ queryKey: ["partner-commissions", coachId] });
  };

  const saveCommission = async (userId: string) => {
    const pct = Number(String(editing[userId] ?? "").replace(",", "."));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      toast({ title: "Comissão inválida", description: "Informe um valor entre 0 e 100%.", variant: "destructive" });
      return;
    }
    setBusy(true);
    // A escrita direta em partner_profiles é bloqueada por RLS; a RPC valida
    // que a parceira pertence ao coach e limita a taxa a 0–100%.
    const { error } = await supabase.rpc("set_partner_commission", {
      p_partner_id: userId,
      p_rate_bp: Math.round(pct * 100),
    });
    setBusy(false);
    if (error) {
      toast({ title: "Falha ao salvar comissão", description: error.message, variant: "destructive" });
      return;
    }
    setEditing((prev) => {
      const next = { ...prev };
      delete next[userId];
      return next;
    });
    qc.invalidateQueries({ queryKey: queryKeys.coachPartners(coachId) });
    toast({ title: "Comissão atualizada", description: "Vale para as próximas comissões." });
  };

  const markPaid = async (commissionIds: string[]) => {
    if (commissionIds.length === 0) return;
    const { data, error } = await supabase.functions.invoke("mark-commission-paid", { body: { commissionIds } });
    if (error) {
      toast({ title: "Falha ao marcar como paga", description: error.message, variant: "destructive" });
      return;
    }
    const paid = (data as { paid?: number } | null)?.paid ?? 0;
    refreshCommissions();
    if (paid === 0) {
      toast({ title: "Nada foi marcado", description: "Essas comissões já estavam pagas ou canceladas.", variant: "destructive" });
      return;
    }
    setPayFor(null);
    toast({ title: paid === 1 ? "Comissão marcada como paga" : `${paid} comissões marcadas como pagas` });
  };

  const cancelCommission = async (commissionId: string, studentName: string) => {
    const ok = await confirm({
      title: "Cancelar comissão?",
      description: `A comissão de ${studentName} sai do saldo a pagar. Use quando ela não deveria existir (ex.: plano mensal antigo).`,
      confirmLabel: "Cancelar comissão",
      destructive: true,
    });
    if (!ok) return;
    const { data, error } = await sb.rpc("cancel_partner_commission", { p_commission_id: commissionId });
    if (error || data === false) {
      toast({ title: "Não foi possível cancelar", variant: "destructive" });
      return;
    }
    refreshCommissions();
    toast({ title: "Comissão cancelada" });
  };

  const revokeCode = async (codeId: string) => {
    setBusy(true);
    const { error } = await supabase.rpc("revoke_access_code", { p_code_id: codeId });
    setBusy(false);
    if (error) {
      toast({ title: "Não foi possível revogar", description: error.message, variant: "destructive" });
      return;
    }
    qc.invalidateQueries({ queryKey: queryKeys.coachAccessCodes(coachId) });
    toast({ title: "Código revogado" });
  };

  const paying = summaries.find((s) => s.partner.user_id === payFor) ?? null;

  return (
    <div className="space-y-6">
      {/* Resumo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Heart className="w-3.5 h-3.5" /> Parceiras ativas</p>
          <p className="text-2xl font-bold mt-1">{partners.filter((p) => p.status === "active").length}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Alunos indicados</p>
          <p className="text-2xl font-bold mt-1">{totals.referred}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> A pagar</p>
          <p className="text-2xl font-bold mt-1 text-amber-500">{formatCents(totals.toPay)}</p>
        </CardContent></Card>
        <Card><CardContent className="p-4">
          <p className="text-xs text-muted-foreground flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> Já pago</p>
          <p className="text-2xl font-bold mt-1 text-emerald-500">{formatCents(totals.paid)}</p>
        </CardContent></Card>
      </div>

      <p className="text-xs text-muted-foreground -mt-3">
        Comissão: uma por aluno indicado, no pagamento de um plano que gera comissão
        {commissionPlans.length > 0 ? ` (${commissionPlans.join(", ")})` : ""}. Os planos e o % de desconto do aluno indicado ficam em
        Financeiro › Meus Planos.
      </p>

      {/* Parceiras */}
      <div className="space-y-3">
        {isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
        {!isLoading && partners.length === 0 && (
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Nenhuma parceira ainda. Use o botão “Convidar” na lista de alunos e escolha “Parceria”.
            </p>
          </CardContent></Card>
        )}
        {summaries.map((s) => {
          const p = s.partner;
          const name = partnerName.get(p.user_id) ?? "Parceira";
          const draft = editing[p.user_id];
          const perStudent = s.referrals.find((r) => r.state === "to_pay" || r.state === "paid")?.amountCents ?? null;
          return (
            <Card key={p.user_id}><CardContent className="p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate flex items-center gap-2">
                    {name}
                    {p.status !== "active" && <Badge variant="outline" className="text-[10px]">{p.status === "inactive" ? "Inativa" : p.status}</Badge>}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {draft === undefined ? (
                      <>
                        Recebe {formatRateBp(p.commission_rate_bp)} do plano pago
                        {perStudent !== null && <> · última comissão: <span className="font-semibold text-foreground">{formatCents(perStudent)}</span></>}
                        <Button
                          size="sm" variant="ghost" className="h-6 px-1.5 gap-1 text-[11px]"
                          onClick={() => setEditing((prev) => ({ ...prev, [p.user_id]: String(p.commission_rate_bp / 100) }))}
                        >
                          <Percent className="w-3 h-3" /> Editar
                        </Button>
                      </>
                    ) : (
                      <>
                        <Input
                          type="number" min={0} max={100} step="0.5" aria-label={`Comissão de ${name} (%)`}
                          className="h-7 w-16 text-xs" value={draft}
                          onChange={(e) => setEditing((prev) => ({ ...prev, [p.user_id]: e.target.value }))}
                        />
                        <span>%</span>
                        <Button size="sm" className="h-7 px-2 gap-1 text-xs" disabled={busy} onClick={() => saveCommission(p.user_id)}>
                          <Check className="w-3 h-3" /> Salvar
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Cancelar edição"
                          onClick={() => setEditing((prev) => { const n = { ...prev }; delete n[p.user_id]; return n; })}>
                          <X className="w-3 h-3" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[11px] text-muted-foreground">A pagar</p>
                    <p className={cn("text-base font-bold", s.toPayCents > 0 ? "text-amber-500" : "text-muted-foreground")}>{formatCents(s.toPayCents)}</p>
                  </div>
                  <Button size="sm" className="gap-1.5" disabled={s.toPayCents <= 0} onClick={() => setPayFor(p.user_id)}>
                    <QrCode className="w-3.5 h-3.5" /> Pagar via PIX
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                {([
                  ["Indicados", s.counts.total, "text-foreground"],
                  ["A pagar", s.counts.to_pay, "text-amber-500"],
                  ["Pagas", s.counts.paid, "text-emerald-500"],
                  ["Aguardando", s.counts.waiting, "text-sky-500"],
                  ["Fora da comissão", s.counts.out_of_rule, "text-muted-foreground"],
                ] as const).map(([label, value, color]) => (
                  <div key={label} className="rounded-lg bg-muted/50 px-2 py-1.5">
                    <p className={cn("text-lg font-bold leading-tight", color)}>{value}</p>
                    <p className="text-[10px] text-muted-foreground">{label}</p>
                  </div>
                ))}
              </div>

              {s.referrals.length > 0 && (
                <Collapsible>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="w-full h-8 gap-1.5 text-xs text-muted-foreground group">
                      Ver alunos indicados <ChevronDown className="w-3.5 h-3.5 transition-transform group-data-[state=open]:rotate-180" />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-1.5 pt-1">
                    {s.referrals.map((r) => (
                      <div key={r.studentId} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{r.name}</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {r.planName ?? "Sem plano pago ainda"}
                            {r.state === "out_of_rule" && " · plano não gera comissão"}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {(r.state === "to_pay" || r.state === "paid" || r.state === "canceled") && (
                            <span className={cn("text-sm font-bold", r.state === "canceled" && "line-through text-muted-foreground")}>{formatCents(r.amountCents)}</span>
                          )}
                          <Badge variant="outline" className={cn("text-[10px]", REFERRAL_LABEL[r.state].className)}>{REFERRAL_LABEL[r.state].label}</Badge>
                          {r.state === "to_pay" && r.commissionId && (
                            <Button size="icon" variant="ghost" className="h-7 w-7" title="Cancelar comissão" aria-label={`Cancelar comissão de ${r.name}`}
                              onClick={() => cancelCommission(r.commissionId!, r.name)}>
                              <Ban className="w-3.5 h-3.5 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </CollapsibleContent>
                </Collapsible>
              )}
            </CardContent></Card>
          );
        })}
      </div>

      {/* Códigos gerados — a geração mora no botão "Convidar" do painel (InviteDialog) */}
      <Card><CardContent className="p-4">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <button type="button" className="w-full flex items-center justify-between text-left group">
              <span>
                <span className="block text-sm font-bold">Códigos gerados ({codes.length})</span>
                <span className="block text-[11px] text-muted-foreground">Para gerar um novo convite, use o botão “Convidar” na lista de alunos.</span>
              </span>
              <ChevronDown className="w-4 h-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-1.5 pt-3 max-h-80 overflow-y-auto">
            {codes.length === 0 && <p className="text-xs text-muted-foreground">Nenhum código gerado ainda.</p>}
            {codes.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">
                    {(c.student_id ? studentNames[c.student_id] : null)
                      ?? (c.note?.trim() || null)
                      ?? (c.partner_id ? partnerName.get(c.partner_id) : null)
                      ?? "Sem nome informado"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    <span className="font-mono">{c.code}</span>
                    {" · "}
                    {c.kind === "partner"
                      ? `Convite de parceria · ${formatRateBp(c.partner_commission_bp ?? 1000)}`
                      : c.partner_id
                        ? `Indicação de ${partnerName.get(c.partner_id) ?? "parceira"}`
                        : "Aluno"}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline" className={c.status === "activated" || c.status === "used" ? STATUS_BADGE.paid : c.status === "void" ? STATUS_BADGE.canceled : STATUS_BADGE.pending}>
                    {c.status === "activated" || c.status === "used" ? "Usado" : c.status === "void" ? "Revogado" : "Disponível"}
                  </Badge>
                  <Button aria-label="Copiar código" size="icon" variant="ghost" onClick={() => {
                    navigator.clipboard?.writeText(c.code);
                    toast({ title: "Código copiado" });
                  }}><Copy className="w-4 h-4" /></Button>
                  {c.status !== "activated" && c.status !== "used" && c.status !== "void" && (
                    <Button
                      size="icon" variant="ghost" title="Revogar código" aria-label="Revogar código"
                      disabled={busy} onClick={() => revokeCode(c.id)}
                    >
                      <Ban className="w-4 h-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CollapsibleContent>
        </Collapsible>
      </CardContent></Card>

      <PartnerPixDialog
        open={!!paying}
        onOpenChange={(o) => { if (!o) setPayFor(null); }}
        partner={paying?.partner ?? null}
        partnerName={paying ? partnerName.get(paying.partner.user_id) ?? "Parceira" : ""}
        amountCents={paying?.toPayCents ?? 0}
        onMarkPaid={() => markPaid(paying?.payableIds ?? [])}
        onPixSaved={() => qc.invalidateQueries({ queryKey: queryKeys.coachPartners(coachId) })}
      />
    </div>
  );
}

export default PartnersTab;
