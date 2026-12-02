import { describe, expect, it } from "vitest";
import { normalizePixKey, planGeneratesCommission, summarizePartners } from "@/lib/partnerOverview";
import { compareManualOrder } from "@/hooks/useCoachStudents";
import type { PartnerCommission, PartnerProfile } from "@/hooks/usePartnerships";

const COACH = "c1";
const partner = (id: string): PartnerProfile => ({
  user_id: id, coach_id: COACH, status: "active", commission_rate_bp: 1000,
  pix_type: "cpf", pix_key: "123.456.789-00", pix_holder_name: "Ana", activated_at: "2026-11-01", deactivated_at: null,
});
const commission = (o: Partial<PartnerCommission>): PartnerCommission => ({
  id: "k", student_id: "s", partner_id: "p1", coach_id: COACH, gross_amount_cents: 72000, commission_rate_bp: 1000,
  commission_amount_cents: 7200, eligible: true, status: "available", period_id: null, created_at: "2026-11-10", paid_at: null, ...o,
});
const plans = [
  { slug: "mensal", coach_id: COACH, duration_months: 1, partner_commission: false },
  { slug: "tri", coach_id: COACH, duration_months: 3, partner_commission: true },
  { slug: "semestral", coach_id: COACH, duration_months: 6, partner_commission: true },
];

describe("planGeneratesCommission", () => {
  it("segue o que o plano diz em Meus Planos", () => {
    expect(planGeneratesCommission({ plan_slug: "mensal", cycle_months: 1 }, plans, COACH)).toBe(false);
    expect(planGeneratesCommission({ plan_slug: "tri", cycle_months: 3 }, plans, COACH)).toBe(true);
  });
  it("sem plano no catálogo: só trimestral e semestral", () => {
    expect(planGeneratesCommission({ plan_slug: "x", cycle_months: 6 }, [], COACH)).toBe(true);
    expect(planGeneratesCommission({ plan_slug: "x", cycle_months: 12 }, [], COACH)).toBe(false);
    expect(planGeneratesCommission({ plan_slug: "x", cycle_months: 1 }, [], COACH)).toBe(false);
  });
});

describe("summarizePartners", () => {
  const base = {
    coachId: COACH,
    partners: [partner("p1"), partner("p2")],
    attributions: [
      { student_id: "a", partner_id: "p1", attributed_at: null },
      { student_id: "b", partner_id: "p1", attributed_at: null },
      { student_id: "c", partner_id: "p1", attributed_at: null },
      { student_id: "d", partner_id: "p1", attributed_at: null },
      { student_id: "e", partner_id: "p2", attributed_at: null },
    ],
    commissions: [
      commission({ id: "ka", student_id: "a", status: "available", commission_amount_cents: 7200 }),
      commission({ id: "kb", student_id: "b", status: "paid", commission_amount_cents: 13000 }),
      // aluno excluído (LGPD): a comissão continua no saldo
      commission({ id: "kx", student_id: null, status: "pending", commission_amount_cents: 5000 }),
    ],
    subscriptions: [
      { student_id: "c", plan_slug: "mensal", plan_name: "Mensal", cycle_months: 1, status: "active" },
      { student_id: "d", plan_slug: "tri", plan_name: "Trimestral", cycle_months: 3, status: "pending" },
    ],
    plans,
    studentNames: { a: "Ana", b: "Bia", c: "Carla", d: "Duda" },
  };

  it("conta indicados por parceira e o estado de cada aluno", () => {
    const [p1, p2] = summarizePartners(base);
    expect(p1.counts).toMatchObject({ total: 4, to_pay: 1, paid: 1, out_of_rule: 1, waiting: 1 });
    expect(p1.referrals.find((r) => r.studentId === "c")?.state).toBe("out_of_rule");
    expect(p1.referrals.find((r) => r.studentId === "d")?.state).toBe("waiting");
    expect(p1.referrals[0].state).toBe("to_pay");
    expect(p2.counts.total).toBe(1);
    expect(p2.toPayCents).toBe(0);
  });

  it("a pagar inclui comissão de aluno excluído; pago soma as pagas", () => {
    const [p1] = summarizePartners(base);
    expect(p1.toPayCents).toBe(7200 + 5000);
    expect(p1.paidCents).toBe(13000);
    expect(p1.payableIds.sort()).toEqual(["ka", "kx"]);
  });

  it("comissão cancelada não entra no saldo", () => {
    const [p1] = summarizePartners({ ...base, commissions: [commission({ id: "ka", student_id: "a", status: "canceled" })] });
    expect(p1.referrals.find((r) => r.studentId === "a")?.state).toBe("canceled");
    expect(p1.toPayCents).toBe(0);
    expect(p1.payableIds).toEqual([]);
  });
});

describe("normalizePixKey", () => {
  it("formata a chave como o banco espera", () => {
    expect(normalizePixKey("cpf", "123.456.789-00")).toBe("12345678900");
    expect(normalizePixKey("phone", "(11) 91234-5678")).toBe("+5511912345678");
    expect(normalizePixKey("phone", "+55 11 91234-5678")).toBe("+5511912345678");
    expect(normalizePixKey("email", " Ana@Mail.com ")).toBe("ana@mail.com");
  });
});

describe("compareManualOrder", () => {
  it("quem tem posição vem antes, na posição; o resto por nome", () => {
    const rows = [
      { name: "Zé", manualOrder: null },
      { name: "Bia", manualOrder: 2 },
      { name: "Ana", manualOrder: null },
      { name: "Caio", manualOrder: 1 },
    ];
    expect([...rows].sort(compareManualOrder).map((r) => r.name)).toEqual(["Caio", "Bia", "Ana", "Zé"]);
  });
});
