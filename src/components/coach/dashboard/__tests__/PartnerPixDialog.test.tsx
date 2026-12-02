import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const rpc = vi.fn(async () => ({ data: null, error: null }));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: { rpc: (...a: unknown[]) => rpc(...(a as [])) } }));
vi.mock("qrcode", () => ({ default: { toDataURL: async () => "data:image/png;base64,AAA" } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { PartnerPixDialog } from "../PartnerPixDialog";
import type { PartnerProfile } from "@/hooks/usePartnerships";

const partner = (o: Partial<PartnerProfile> = {}): PartnerProfile => ({
  user_id: "11111111-2222-3333-4444-555555555555", coach_id: "c", status: "active", commission_rate_bp: 1000,
  pix_type: "phone", pix_key: "(11) 91234-5678", pix_holder_name: "Ana Souza", activated_at: "", deactivated_at: null, ...o,
});

describe("PartnerPixDialog", () => {
  it("gera o PIX copia e cola com a chave e o valor e marca como pago", async () => {
    const onMarkPaid = vi.fn(async () => {});
    render(<PartnerPixDialog open onOpenChange={() => {}} partner={partner()} partnerName="Ana" amountCents={7200}
      onMarkPaid={onMarkPaid} onPixSaved={() => {}} />);
    const code = (screen.getByLabelText("PIX copia e cola") as HTMLInputElement).value;
    expect(code).toContain("br.gov.bcb.pix");
    expect(code).toContain("+5511912345678");
    expect(code).toContain("540572.00");
    expect(await screen.findByAltText("QR Code PIX da comissão")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Já fiz o PIX/ }));
    await waitFor(() => expect(onMarkPaid).toHaveBeenCalled());
  });

  it("sem chave: pede para cadastrar e salva pela RPC", async () => {
    const onPixSaved = vi.fn();
    render(<PartnerPixDialog open onOpenChange={() => {}} partner={partner({ pix_key: null, pix_type: null })} partnerName="Ana"
      amountCents={7200} onMarkPaid={async () => {}} onPixSaved={onPixSaved} />);
    expect(screen.getByText(/ainda não tem chave PIX/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Chave"), { target: { value: "123.456.789-00" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar chave/ }));
    await waitFor(() => expect(onPixSaved).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith("set_partner_pix", expect.objectContaining({ p_pix_type: "cpf", p_pix_key: "123.456.789-00" }));
  });
});
