import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const FORMULA = "Vitamina D3 12.000 UI + Vitamina K2 MK7 300 mcg + Metilcobalamina (B12) 2 mg";
let payload: Record<string, unknown> = {};

vi.mock("@/hooks/useAuthUserId", () => ({ useAuthUserId: () => "aluna-1" }));
vi.mock("@/hooks/useHighlightTarget", () => ({ useHighlightTarget: () => {} }));
vi.mock("@/components/student/PreviewModeBar", () => ({ default: () => null }));
vi.mock("@/components/student/ProtocolQuestionButton", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "order", "limit"]) q[m] = () => q;
  q.maybeSingle = () => Promise.resolve({ data: { id: "p1", payload }, error: null });
  return { supabase: q };
});

import Supplements from "../Supplements";

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><Supplements /></MemoryRouter>
    </QueryClientProvider>,
  );

const openSupplements = async () => {
  const header = await screen.findByText("Suplementos prescritos");
  fireEvent.click(header);
};

describe("Suplementos prescritos — visão do aluno", () => {
  let writeText: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
  });

  it("mostra só os botões dos grupos que têm itens e copia o texto de cada um", async () => {
    payload = {
      guidelines: {},
      supplements: [
        { name: FORMULA, purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", quoteQuantity: "60 doses", posology: "1 dose", timing: "Ao acordar (jejum)", studentAlias: "Sublingual Manhã" },
        { name: "Creatina Monohidratada", dose: "5g", purchaseType: "pronto" },
        { name: "Ômega 3", dose: "2 cápsulas", purchaseType: "produtos_naturais" },
      ],
    };
    renderPage();
    await openSupplements();

    expect(await screen.findByRole("button", { name: /Copiar Manipulação para Cotação/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Copiar Suplementos Prontos/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Copiar Farmácia/ })).toBeNull(); // grupo vazio: sem botão
    expect(screen.queryByText(/Outros?$/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Copiar Manipulação para Cotação/ }));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("1) Fórmula Sublingual — 60 doses\n- Vitamina D3 12.000 UI\n- Vitamina K2 MK7 300 mcg\n- Metilcobalamina (B12) 2 mg\nPosologia: 1 dose (Ao acordar)"));

    fireEvent.click(screen.getByRole("button", { name: /Copiar Suplementos Prontos/ }));
    expect(writeText).toHaveBeenLastCalledWith("Lista de suplementos:\n- Creatina Monohidratada — 5g\n- Ômega 3 — 2 cápsulas");
  });

  it("Farmácia copia no mesmo formato enxuto dos prontos", async () => {
    payload = { guidelines: {}, supplements: [{ name: "Dipirona", dose: "1 cp", purchaseType: "farmacia" }, { name: "Vitamina C", purchaseType: "farmacia" }] };
    renderPage();
    await openSupplements();
    fireEvent.click(await screen.findByRole("button", { name: /Copiar Farmácia/ }));
    expect(writeText).toHaveBeenLastCalledWith("Lista de suplementos:\n- Dipirona — 1 cp\n- Vitamina C");
  });

  it("legado com purchaseType 'outros' e fórmula sem dose aparece como manipulação", async () => {
    payload = { guidelines: {}, supplements: [{ name: FORMULA, dose: "", purchaseType: "outros" }] };
    renderPage();
    await openSupplements();
    expect(await screen.findByRole("button", { name: /Copiar Manipulação para Cotação/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Copiar Suplementos Prontos/ })).toBeNull();
  });

  it("itens desmarcados da cotação continuam na lista, mas não geram botão", async () => {
    payload = { guidelines: {}, supplements: [{ name: "Creatina", dose: "5g", purchaseType: "pronto", needsPurchase: false }] };
    renderPage();
    await openSupplements();
    expect((await screen.findAllByText(/Creatina/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Copiar/ })).toBeNull();
  });

  it("apelido vira o título, com 'Ver fórmula' e 'Forma • posologia'; sem apelido mostra a fórmula completa", async () => {
    payload = {
      guidelines: {},
      supplements: [
        { name: FORMULA, purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", posology: "1 dose", studentAlias: "Sublingual Manhã", timing: "Manhã" },
        { name: "Zinco + Selênio 200 mcg", purchaseType: "manipulacao", pharmaceuticalForm: "capsula", posology: "1 cápsula", timing: "Noite" },
      ],
    };
    renderPage();
    await openSupplements();
    const list = await screen.findByText("Ver fórmula");
    const item = list.closest("li")!;
    expect(within(item).getByText("Sublingual Manhã")).toBeTruthy();
    expect(within(item).getByText(/Sublingual • 1 dose/)).toBeTruthy();
    expect(within(item).getByText(/Metilcobalamina \(B12\) 2 mg/)).toBeTruthy();
    expect(screen.getAllByText("Zinco + Selênio 200 mcg").length).toBeGreaterThan(0);
  });

  it("'Ver fórmula' de fórmula com 1 ativo mostra o ativo sem o parêntese da forma", async () => {
    payload = {
      guidelines: {},
      supplements: [{ name: "Melatonina 0,21 mg (Obs: Sublingual)", purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", posology: "1 dose", studentAlias: "Sono" }],
    };
    renderPage();
    await openSupplements();
    const item = (await screen.findByText("Ver fórmula")).closest("li")!;
    expect(within(item).getByText("Melatonina 0,21 mg")).toBeTruthy();
    expect(within(item).queryByText(/Obs:/)).toBeNull();
  });

  it("item ligado a uma refeição mostra 'Com <refeição>' na lista", async () => {
    payload = { guidelines: {}, supplements: [{ name: "Ômega 3", dose: "2 cápsulas", purchaseType: "pronto", timing: "Com refeição", mealRef: "Almoço" }] };
    renderPage();
    await openSupplements();
    expect((await screen.findAllByText("Com Almoço")).length).toBeGreaterThan(0);
  });

  it("horário 'Outro' vira 'Sem horário' e nunca aparece 'Outro' para o aluno", async () => {
    payload = {
      guidelines: {},
      supplements: [
        { name: "Dipirona", dose: "1 cp", purchaseType: "farmacia", timing: "Outro" },
        { name: "A + B", purchaseType: "manipulacao", pharmaceuticalForm: "outro", posology: "1 dose", timing: "Outro" },
      ],
    };
    renderPage();
    await openSupplements();
    expect((await screen.findAllByText("Sem horário")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Outros?$/)).toBeNull();
    expect(screen.queryByText(/• Outro/)).toBeNull();
  });
});
