import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ isAdmin: false, invoke: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    rpc: async () => ({ data: h.isAdmin, error: null }),
    functions: { invoke: (...a: unknown[]) => h.invoke(...a) },
  },
}));
vi.mock("@/hooks/usePartnerships", () => ({
  useCoachPartners: () => ({ data: [] }),
  usePartnerDisplayNames: () => ({ data: new Map() }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { InviteDialog } from "../InviteDialog";

const renderDialog = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InviteDialog open onOpenChange={() => {}} coachId="c1" coachName="Rennan" />
    </QueryClientProvider>,
  );

describe("InviteDialog", () => {
  beforeEach(() => { h.isAdmin = false; h.invoke.mockReset(); });

  it("coach comum vê Aluno, Indicação e Parceria; sem Coach", async () => {
    renderDialog();
    expect(await screen.findByRole("radio", { name: /Aluno/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Indicação/ })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Parceria/ })).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("radio", { name: /Coach/ })).toBeNull();
  });

  it("admin também vê Coach", async () => {
    h.isAdmin = true;
    renderDialog();
    expect(await screen.findByRole("radio", { name: /Coach/ })).toBeTruthy();
  });

  it("gera convite de aluno de uso único e mostra a mensagem pronta", async () => {
    h.invoke.mockResolvedValue({ data: { accessCode: { code: "ELT-7K4P92" } }, error: null });
    renderDialog();
    fireEvent.change(screen.getByLabelText(/Nome do aluno/), { target: { value: "Maria Silva" } });
    fireEvent.click(screen.getByRole("button", { name: /Gerar convite/ }));
    const box = (await screen.findByTestId("invite-message")) as HTMLTextAreaElement;
    expect(h.invoke).toHaveBeenCalledWith("generate-access-code", expect.objectContaining({
      body: expect.objectContaining({ kind: "student", partnerId: null }),
    }));
    expect(box.value).toMatch(/^Oi, Maria!/);
    expect(box.value).toContain("anamnesis?codigo=ELT-7K4P92");
    expect(box.value).toContain("Adicionar à Tela de Início");
  });

  it("parceria envia kind partner", async () => {
    h.invoke.mockResolvedValue({ data: { accessCode: { code: "ELT-AAAAAA" } }, error: null });
    renderDialog();
    fireEvent.click(await screen.findByRole("radio", { name: /Parceria/ }));
    fireEvent.click(screen.getByRole("button", { name: /Gerar convite/ }));
    await waitFor(() => expect(h.invoke).toHaveBeenCalled());
    expect(h.invoke.mock.calls[0][1].body.kind).toBe("partner");
    expect(((await screen.findByTestId("invite-message")) as HTMLTextAreaElement).value).toContain("convite de parceria");
  });
});
