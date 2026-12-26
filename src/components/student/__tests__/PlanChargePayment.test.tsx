/**
 * Formas de pagamento de uma cobrança: PIX, cartão e, só com plano configurado,
 * o link direto (que passa pelo mesmo `pay` do aceite de contrato).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const pay = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  const rows: Record<string, unknown> = { coach_students: { coach_id: "c1" }, profiles: { pix_key: "chave@exemplo.com" } };
  const builder = (table: string) => {
    const api: unknown = new Proxy({}, {
      get: (_t, prop) => prop === "then"
        ? (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows[table] ?? null, error: null }).then(ok)
        : () => api,
    });
    return api;
  };
  return { supabase: { from: builder, rpc: () => builder("rpc") } };
});
vi.mock("@/hooks/usePlanCheckout", () => ({ usePlanCheckout: () => ({ busy: null, pay, contractDialog: null }) }));
vi.mock("@/hooks/useStudentPlans", () => ({
  useMyStudentSubscription: () => ({ data: null }),
  useStudentPlanCatalog: () => ({ data: [{ slug: "trimestral", name: "Trimestral", duration_months: 3, kind: "coaching", price_cents: 45000 }] }),
}));
vi.mock("@/lib/studentAccess", async (orig) => ({ ...(await orig<typeof import("@/lib/studentAccess")>()), fetchMyPlanQuotes: async () => null }));

import { PlanChargePayment, type OpenCharge } from "@/components/student/PlanChargePayment";

const planCharge: OpenCharge = { id: "f1", amount: 450, due_date: "2026-12-30", plan_slug: "trimestral" };
const oneOff: OpenCharge = { id: "f2", amount: 80, due_date: null };

const show = (charge: OpenCharge, props: { pixKey?: string | null; preview?: boolean } = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PlanChargePayment userId="a1" charge={charge} {...props} />
    </QueryClientProvider>,
  );

afterEach(() => { cleanup(); pay.mockReset(); });

describe("PlanChargePayment", () => {
  it("com plano configurado oferece o link direto e leva os dados do contrato", () => {
    show(planCharge);
    fireEvent.click(screen.getByRole("button", { name: /Link direto do meu plano/ }));
    expect(pay).toHaveBeenCalledWith(
      { finance_id: "f1" }, "pending",
      { slug: "trimestral", name: "Trimestral", duration_months: 3, kind: "coaching" }, 45000,
    );
  });

  it("sem plano (cobrança avulsa) fica só com PIX e cartão", () => {
    show(oneOff);
    expect(screen.getByRole("button", { name: "PIX" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cartão de crédito" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Link direto/ })).toBeNull();
    expect(screen.queryByText(/vencimento/)).toBeNull();
  });

  it("PIX mostra a chave do treinador, buscada quando a tela não a tem", async () => {
    show(planCharge);
    fireEvent.click(screen.getByRole("button", { name: "PIX" }));
    await waitFor(() => expect(screen.getByText("chave@exemplo.com")).toBeInTheDocument());
    expect(pay).not.toHaveBeenCalled();
  });

  it("no modo espelho o link direto não abre checkout", () => {
    show(planCharge, { preview: true, pixKey: null });
    expect(screen.getByRole("button", { name: /Link direto do meu plano/ })).toBeDisabled();
  });
});
