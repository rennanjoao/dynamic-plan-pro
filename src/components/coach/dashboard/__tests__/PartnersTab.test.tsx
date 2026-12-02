import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: () => ({ in: async () => ({ data: [{ user_id: "a", full_name: "Ana Lima" }, { user_id: "c", full_name: "Carla" }] }) }) }),
    rpc: vi.fn(), functions: { invoke: vi.fn() },
  },
}));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: { rpc: vi.fn() } }));
vi.mock("@/components/ConfirmProvider", () => ({ useConfirm: () => async () => true }));
vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AAA" } }));

const partner = { user_id: "p1", coach_id: "c1", status: "active", commission_rate_bp: 1000, pix_type: "cpf", pix_key: "12345678900", pix_holder_name: "Júlia", activated_at: "", deactivated_at: null };
vi.mock("@/hooks/usePartnerships", () => ({
  useCoachPartners: () => ({ data: [partner], isLoading: false }),
  useCoachAccessCodes: () => ({ data: [] }),
  usePartnerCommissions: () => ({ data: [{ id: "k1", student_id: "a", partner_id: "p1", coach_id: "c1", gross_amount_cents: 72000, commission_rate_bp: 1000, commission_amount_cents: 7200, eligible: true, status: "available", period_id: null, created_at: "", paid_at: null }] }),
  useCoachAttributions: () => ({ data: [{ student_id: "a", partner_id: "p1", attributed_at: null }, { student_id: "c", partner_id: "p1", attributed_at: null }] }),
  usePartnerDisplayNames: () => new Map([["p1", "Júlia Costa"]]),
}));
vi.mock("@/hooks/useStudentPlans", () => ({
  useCoachSubscriptions: () => ({ data: [{ student_id: "c", plan_slug: "mensal", plan_name: "Mensal", cycle_months: 1, status: "active" }] }),
  useStudentPlanCatalog: () => ({ data: [
    { id: "1", slug: "mensal", name: "Mensal", coach_id: "c1", duration_months: 1, is_active: true, partner_commission: false },
    { id: "2", slug: "tri", name: "Trimestral", coach_id: "c1", duration_months: 3, is_active: true, partner_commission: true },
  ] }),
}));

import { PartnersTab } from "../PartnersTab";

describe("PartnersTab", () => {
  it("mostra a parceira com indicados, fora da comissão, a pagar e o PIX", async () => {
    render(<QueryClientProvider client={new QueryClient()}><PartnersTab coachId="c1" /></QueryClientProvider>);
    expect(screen.getByText("Júlia Costa")).toBeTruthy();
    expect(screen.getByText(/Trimestral\)/)).toBeTruthy();
    expect(screen.getAllByText("R$ 72,00").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Ver alunos indicados/ }));
    expect(await screen.findByText("Ana Lima")).toBeTruthy();
    expect(screen.getByText("Fora da comissão", { selector: "div" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Pagar via PIX/ }));
    expect((await screen.findByLabelText("PIX copia e cola") as HTMLInputElement).value).toContain("12345678900");
  });
});
