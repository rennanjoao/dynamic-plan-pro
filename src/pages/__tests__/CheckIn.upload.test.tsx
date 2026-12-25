import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ inserts: [] as Array<{ payload: Record<string, unknown> }>, upload: vi.fn() }));

vi.mock("@/integrations/supabase/untyped", () => {
  const q: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "order", "limit"]) q[m] = () => q;
  q.maybeSingle = () => Promise.resolve({ data: null, error: null });
  q.insert = (row: { payload: Record<string, unknown> }) => {
    h.inserts.push(row);
    return { select: () => ({ single: async () => ({ data: { id: "ci-1" }, error: null }) }) };
  };
  return { sb: q };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}), functions: { invoke: vi.fn(async () => ({ error: null })) } } }));
vi.mock("@/hooks/useStudentData", () => ({
  useStudentData: () => ({ studentId: "aluna-1", anamnesis: { baseline_metrics: { peso: 70 }, payload: {} } }),
}));
vi.mock("@/lib/studentMedia", () => ({
  uploadStudentPhoto: (...a: unknown[]) => h.upload(...a),
  uploadStudentExam: vi.fn(),
  openMedia: vi.fn(),
  useMediaUrl: (v: string | null) => v,
}));
vi.mock("@/lib/notifyCoach", () => ({ notifyCoach: vi.fn(async () => true) }));
vi.mock("sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn(), warning: vi.fn() } }));

import CheckIn from "../CheckIn";

beforeEach(() => {
  localStorage.clear();
  h.inserts.length = 0;
  h.upload.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:x");
});
afterEach(() => cleanup());

async function attachPhotoAndSubmit() {
  // Uma resposta já preenchida libera o botão de enviar.
  localStorage.setItem("checkin_draft_v1_aluna-1_new", JSON.stringify({ data: { atencao_urgente: "Sim" }, metrics: {}, step: 1, savedAt: Date.now() }));
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/check-in"]}><CheckIn /></MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByPlaceholderText(/Ex: horários, volume de comida/);
  fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
  await waitFor(() => expect(view.container.querySelector('input[accept="image/*"]')).toBeTruthy());
  // Tipo que não é imagem pula a compressão (o jsdom não desenha imagens).
  const file = new File(["x"], "frente.bin", { type: "application/octet-stream" });
  fireEvent.change(view.container.querySelector('input[accept="image/*"]')!, { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
  fireEvent.click(await screen.findByRole("button", { name: /Enviar check-in/ }));
}

describe("Check-in — foto que não sobe", () => {
  it("não envia sem avisar; 'Tentar de novo' envia com a foto", async () => {
    h.upload.mockRejectedValueOnce(new Error("sem rede")).mockResolvedValue("url-da-foto");
    await attachPhotoAndSubmit();
    expect(await screen.findByText("Seu check-in ainda não foi enviado")).toBeTruthy();
    expect(h.inserts).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(h.inserts).toHaveLength(1));
    expect(h.inserts[0].payload.fotos).toMatchObject({ frente: "url-da-foto" });
  });

  it("'Enviar sem eles' é uma escolha explícita", async () => {
    h.upload.mockRejectedValue(new Error("sem rede"));
    await attachPhotoAndSubmit();
    fireEvent.click(await screen.findByRole("button", { name: "Enviar sem eles" }));
    await waitFor(() => expect(h.inserts).toHaveLength(1));
  });
});
