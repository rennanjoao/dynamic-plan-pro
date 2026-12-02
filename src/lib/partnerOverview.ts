/**
 * partnerOverview.ts — visão por parceira na aba Parcerias.
 *
 * Regra (banco, migração 20261202120000): cada plano do "Meus Planos" diz se
 * gera comissão (padrão: trimestral e semestral). A comissão nasce uma vez por
 * aluno, no pagamento de um plano que gera comissão. Aqui só juntamos os dados
 * que o coach já pode ler para mostrar, aluno a aluno, em que pé está cada um.
 */
import type { PartnerCommission, PartnerProfile } from "@/hooks/usePartnerships";

export interface AttributionLite {
  student_id: string;
  partner_id: string;
  attributed_at: string | null;
}

export interface SubscriptionLite {
  student_id: string;
  plan_slug: string | null;
  plan_name: string | null;
  cycle_months: number | null;
  status: string;
  created_at?: string | null;
}

export interface PlanLite {
  slug: string;
  coach_id: string | null;
  duration_months: number;
  partner_commission?: boolean | null;
}

export type ReferralState = "paid" | "to_pay" | "out_of_rule" | "waiting" | "canceled";

export interface ReferralRow {
  studentId: string;
  name: string;
  planName: string | null;
  state: ReferralState;
  amountCents: number;
  commissionId: string | null;
}

export interface PartnerSummary {
  partner: PartnerProfile;
  referrals: ReferralRow[];
  counts: Record<ReferralState, number> & { total: number };
  toPayCents: number;
  paidCents: number;
  /** Comissões que dá para pagar agora (marcadas como pagas de uma vez). */
  payableIds: string[];
}

const PAID_SUB_STATUSES = new Set(["active", "overdue", "expired", "canceled", "paused"]);

/** O plano gera comissão? Usa o "Meus Planos"; sem plano no catálogo, vale trimestral/semestral. */
export function planGeneratesCommission(
  sub: Pick<SubscriptionLite, "plan_slug" | "cycle_months">,
  plans: PlanLite[],
  coachId: string,
): boolean {
  const matches = plans.filter((p) => p.slug === sub.plan_slug && (p.coach_id === coachId || p.coach_id === null));
  const plan = matches.find((p) => p.coach_id === coachId) ?? matches[0];
  if (plan && typeof plan.partner_commission === "boolean") return plan.partner_commission;
  const cycle = plan?.duration_months ?? sub.cycle_months ?? 1;
  return cycle === 3 || cycle === 6;
}

export function summarizePartners(input: {
  coachId: string;
  partners: PartnerProfile[];
  attributions: AttributionLite[];
  commissions: PartnerCommission[];
  subscriptions: SubscriptionLite[];
  plans: PlanLite[];
  studentNames: Record<string, string>;
}): PartnerSummary[] {
  const { coachId, partners, attributions, commissions, subscriptions, plans, studentNames } = input;

  // Assinatura mais recente de cada aluno.
  const subByStudent = new Map<string, SubscriptionLite>();
  [...subscriptions]
    .sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))
    .forEach((s) => { if (!subByStudent.has(s.student_id)) subByStudent.set(s.student_id, s); });

  // Comissão "que vale" de cada aluno: a elegível que não foi cancelada; senão a cancelada.
  const commissionByStudent = new Map<string, PartnerCommission>();
  commissions.forEach((c) => {
    if (!c.student_id || !c.eligible) return;
    const prev = commissionByStudent.get(c.student_id);
    if (!prev || (prev.status === "canceled" && c.status !== "canceled")) commissionByStudent.set(c.student_id, c);
  });

  return partners.map((partner) => {
    const mine = attributions.filter((a) => a.partner_id === partner.user_id);
    const referrals: ReferralRow[] = mine.map((a) => {
      const sub = subByStudent.get(a.student_id);
      const com = commissionByStudent.get(a.student_id);
      const base = {
        studentId: a.student_id,
        name: studentNames[a.student_id] ?? "Aluno sem nome",
        planName: sub?.plan_name ?? null,
        amountCents: 0,
        commissionId: null as string | null,
      };
      if (com && com.partner_id === partner.user_id) {
        const state: ReferralState = com.status === "paid" ? "paid" : com.status === "canceled" ? "canceled" : "to_pay";
        return { ...base, state, amountCents: com.commission_amount_cents, commissionId: com.id };
      }
      if (sub && PAID_SUB_STATUSES.has(sub.status) && !planGeneratesCommission(sub, plans, coachId)) {
        return { ...base, state: "out_of_rule" };
      }
      return { ...base, state: "waiting" };
    });

    const order: Record<ReferralState, number> = { to_pay: 0, waiting: 1, paid: 2, out_of_rule: 3, canceled: 4 };
    referrals.sort((x, y) => order[x.state] - order[y.state] || x.name.localeCompare(y.name, "pt-BR"));

    const counts = { total: referrals.length, paid: 0, to_pay: 0, out_of_rule: 0, waiting: 0, canceled: 0 };
    let toPayCents = 0;
    let paidCents = 0;
    const payableIds: string[] = [];
    referrals.forEach((r) => {
      counts[r.state] += 1;
      if (r.state === "to_pay") { toPayCents += r.amountCents; if (r.commissionId) payableIds.push(r.commissionId); }
      if (r.state === "paid") paidCents += r.amountCents;
    });

    // Comissões de alunos que não estão mais vinculados (ou excluídos) também contam no saldo.
    const listed = new Set(referrals.map((r) => r.commissionId).filter(Boolean));
    commissions.forEach((c) => {
      if (c.partner_id !== partner.user_id || !c.eligible || listed.has(c.id)) return;
      if (c.status === "paid") paidCents += c.commission_amount_cents;
      else if (c.status !== "canceled") { toPayCents += c.commission_amount_cents; payableIds.push(c.id); }
    });

    return { partner, referrals, counts, toPayCents, paidCents, payableIds };
  });
}

/** Chave PIX no formato que o banco espera dentro do QR (telefone com +55, CPF/CNPJ só dígitos). */
export function normalizePixKey(type: string | null, key: string): string {
  const raw = key.trim();
  const digits = raw.replace(/\D/g, "");
  switch (type) {
    case "cpf":
    case "cnpj":
      return digits;
    case "phone":
      return `+${digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`}`;
    case "email":
    case "random":
      return raw.toLowerCase();
    default:
      if (raw.includes("@")) return raw.toLowerCase();
      return raw;
  }
}
