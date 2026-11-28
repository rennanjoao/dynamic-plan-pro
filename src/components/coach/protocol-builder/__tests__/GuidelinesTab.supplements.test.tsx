import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("@/components/coach/GuidelinesTemplateQuickPicker", () => ({ GuidelinesTemplateQuickPicker: () => null }));
vi.mock("../ModelsMenu", () => ({ ModelsMenu: () => null }));

import type { ProtocolPayload } from "@/lib/protocolSchema";
import { GuidelinesTab } from "../GuidelinesTab";

const FORMULA = "Vitamina D3 12.000 UI + Vitamina K2 MK7 300 mcg";

const makePayload = (supplements: unknown[], extra: Record<string, unknown> = {}) =>
  ({ guidelines: { training: "", diet: "", weekOrganization: "", supplementation: "" }, meals: [], supplements, supplementCombos: [], ...extra }) as never;

function setup(supplements: unknown[], extra: Record<string, unknown> = {}) {
  const setPayload = vi.fn();
  render(<GuidelinesTab payload={makePayload(supplements, extra)} setPayload={setPayload} />);
  const last = () => (setPayload.mock.calls.at(-1)![0] as { supplements: Array<Record<string, unknown>> }).supplements;
  return { setPayload, last };
}

describe("Editor de suplementos prescritos", () => {
  it("legado 'outros' com fórmula e dose vazia aparece como Manipulado, sem gravar nada até editar", () => {
    const { setPayload } = setup([{ name: FORMULA, dose: "", timing: "", notes: "", purchaseType: "outros" }]);
    expect(screen.getByRole("button", { name: "Manipulado" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Pronto" }).getAttribute("aria-pressed")).toBe("false");
    expect(setPayload).not.toHaveBeenCalled();
  });

  it("ao editar o item, grava o tipo efetivo (outros → manipulacao)", () => {
    const { last } = setup([{ name: FORMULA, dose: "", timing: "", notes: "", purchaseType: "outros" }]);
    fireEvent.change(screen.getByLabelText("Posologia"), { target: { value: "2 doses" } });
    expect(last()[0]).toMatchObject({ purchaseType: "manipulacao", posology: "2 doses" });
  });

  it("'produtos_naturais' é lido como Pronto e mostra nome + dose (sem textarea de fórmula)", () => {
    setup([{ name: "Spirulina", dose: "3g", purchaseType: "produtos_naturais" }]);
    expect(screen.getByRole("button", { name: "Pronto" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByPlaceholderText(/Dose/)).toBeTruthy();
    expect(screen.queryByLabelText("Posologia")).toBeNull();
  });

  it("segmentado grava manipulacao/pronto/farmacia; Manipulado sugere posologia '1 dose'", () => {
    const { last } = setup([{ name: "Creatina", dose: "5g", purchaseType: "pronto" }]);
    fireEvent.click(screen.getByRole("button", { name: "Farmácia" }));
    expect(last()[0].purchaseType).toBe("farmacia");
    fireEvent.click(screen.getByRole("button", { name: "Manipulado" }));
    expect(last()[0].purchaseType).toBe("manipulacao");
    expect(last()[0].posology).toBe("5g"); // a dose "5g" vira a posologia (não é trocada por "1 dose")
  });

  it("trocar para Pronto/Farmácia leva a posologia para o campo Dose (nada fica escondido)", () => {
    const { last } = setup([{ name: "A + B", purchaseType: "manipulacao", pharmaceuticalForm: "capsula", posology: "2 cápsulas" }]);
    fireEvent.click(screen.getByRole("button", { name: "Pronto" }));
    expect(last()[0]).toMatchObject({ purchaseType: "pronto", dose: "2 cápsulas" });
    expect(last()[0].posology).toBeUndefined();
    expect(last()[0].pharmaceuticalForm).toBe("capsula"); // forma volta junto se o coach reverter
  });

  it("trocar para Pronto mantém a dose que já existe", () => {
    const { last } = setup([{ name: "Creatina", purchaseType: "farmacia", dose: "5g", posology: "1 dose" }]);
    fireEvent.click(screen.getByRole("button", { name: "Pronto" }));
    expect(last()[0]).toMatchObject({ purchaseType: "pronto", dose: "5g" });
  });

  it("Manipulado sem dose nem posologia sugere '1 dose'", () => {
    const { last } = setup([{ name: "A + B", dose: "", purchaseType: "pronto" }]);
    fireEvent.click(screen.getByRole("button", { name: "Manipulado" }));
    expect(last()[0]).toMatchObject({ purchaseType: "manipulacao", posology: "1 dose" });
  });

  it("forma farmacêutica e quantidade de cotação em 1 clique", () => {
    const { last } = setup([{ name: FORMULA, purchaseType: "manipulacao", posology: "1 dose" }]);
    fireEvent.click(screen.getByRole("button", { name: "Sublingual" }));
    expect(last()[0].pharmaceuticalForm).toBe("sublingual");
    fireEvent.click(screen.getByRole("button", { name: "60 doses" }));
    expect(last()[0].quoteQuantity).toBe("60 doses");
  });

  it("detalhes opcionais ficam fechados por padrão e abrem com apelido e chips de objetivo", () => {
    const { last } = setup([{ name: FORMULA, purchaseType: "manipulacao" }]);
    expect(screen.queryByPlaceholderText("Ex.: Sublingual Manhã")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Detalhes opcionais/ }));
    fireEvent.change(screen.getByPlaceholderText("Ex.: Sublingual Manhã"), { target: { value: "Sublingual Manhã" } });
    expect(last()[0].studentAlias).toBe("Sublingual Manhã");
    fireEvent.click(screen.getByRole("button", { name: "Sono" }));
    expect(last()[0].goals).toEqual(["Sono"]);
    // objetivo por chips, sem opção genérica "Outro" (a pílula "Outro" é só da forma farmacêutica)
    expect(screen.getAllByText("Outro")).toHaveLength(1);
  });

  it("objetivo legado que é um chip aparece marcado e o 1º clique desmarca", () => {
    const { last } = setup([{ name: "Creatina", dose: "5g", purchaseType: "pronto", objective: "performance" }]);
    fireEvent.click(screen.getByRole("button", { name: /Detalhes opcionais/ }));
    expect(screen.getByRole("button", { name: "Performance" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Performance" }));
    expect(last()[0].goals).toEqual([]);
  });

  it("objetivo legado sem chip (ex.: Hipertrofia) vira aviso 'Objetivo anterior' e não bloqueia os chips", () => {
    const { last } = setup([{ name: "Creatina", dose: "5g", purchaseType: "pronto", objective: "hipertrofia" }]);
    fireEvent.click(screen.getByRole("button", { name: /Detalhes opcionais/ }));
    expect(screen.getByText("Objetivo anterior: Hipertrofia")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sono" }));
    expect(last()[0].goals).toEqual(["Sono"]);
  });

  it("horário antigo em texto livre aparece no select (não finge 'sem horário')", () => {
    setup([{ name: "Creatina", dose: "5g", purchaseType: "pronto", timing: "Antes do treino" }]);
    expect(screen.getByLabelText("Quando tomar").textContent).toContain("Antes do treino");
  });

  it("horário 'Outro' é lido como sem horário", () => {
    setup([{ name: "Creatina", dose: "5g", purchaseType: "pronto", timing: "Outro" }]);
    expect(screen.getByLabelText("Quando tomar").textContent).toContain("sem horário");
  });

  it("refeição vinculada que saiu da dieta continua visível, marcada como fora da dieta", () => {
    setup(
      [{ name: "Ômega 3", dose: "2", purchaseType: "pronto", timing: "Com refeição", mealRef: "Jantar antigo" }],
      { meals: [{ name: "Café da manhã", time: "07:00" }] },
    );
    expect(screen.getByLabelText("Quando tomar").textContent).toContain("Jantar antigo (fora da dieta)");
  });

  it("refeição que existe na dieta aparece pelo nome", () => {
    setup(
      [{ name: "Ômega 3", dose: "2", purchaseType: "pronto", timing: "Com refeição", mealRef: "Almoço" }],
      { meals: [{ name: "Almoço", time: "12:30" }] },
    );
    const text = screen.getByLabelText("Quando tomar").textContent ?? "";
    expect(text).toContain("Almoço");
    expect(text).not.toContain("fora da dieta");
  });

  it("adicionar o 2º suplemento mantém o 1º aberto (e o novo também)", () => {
    function Harness() {
      const [p, setP] = useState<ProtocolPayload>(makePayload([{ name: FORMULA, purchaseType: "manipulacao", posology: "1 dose" }]));
      return <GuidelinesTab payload={p} setPayload={setP} />;
    }
    render(<Harness />);
    expect(screen.queryAllByRole("button", { name: "Recolher suplemento" })).toHaveLength(0); // 1 item: sem chevron
    fireEvent.click(screen.getByRole("button", { name: "Suplemento" }));
    expect(screen.getAllByRole("button", { name: "Recolher suplemento" })).toHaveLength(2);
    expect(screen.getAllByLabelText("Posologia")).toHaveLength(2);
  });

  it("card recolhido mostra apelido (ou nome) e o horário", () => {
    setup([
      { name: FORMULA, purchaseType: "manipulacao", studentAlias: "Sublingual Manhã", timing: "Manhã" },
      { name: "Creatina", dose: "5g", purchaseType: "pronto", timing: "Com refeição", mealRef: "Almoço" },
    ]);
    expect(screen.getByText("Sublingual Manhã")).toBeTruthy();
    expect(screen.getByText(/· Manhã/)).toBeTruthy();
    expect(screen.getByText(/· Com Almoço/)).toBeTruthy();
  });

  it("combo: a lista mostra o apelido e 'Forma • posologia' em vez da fórmula inteira", () => {
    setup([
      { name: FORMULA, purchaseType: "manipulacao", pharmaceuticalForm: "sublingual", posology: "1 dose", studentAlias: "Sublingual Manhã" },
      { name: "Creatina", dose: "5g", purchaseType: "pronto" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: /Criar combo/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Sublingual Manhã")).toBeTruthy();
    expect(within(dialog).getByText(/Sublingual • 1 dose/)).toBeTruthy();
    expect(within(dialog).getByText(/Creatina/)).toBeTruthy();
    expect(within(dialog).getByText(/— 5g/)).toBeTruthy();
    expect(within(dialog).queryByText(FORMULA)).toBeNull();
  });

  it("mantém 'Incluir na cotação/compra' e o botão Criar combo", () => {
    const { last } = setup([
      { name: "A", dose: "1", purchaseType: "pronto" },
      { name: "B", dose: "1", purchaseType: "pronto" },
    ]);
    expect(screen.getByRole("button", { name: /Criar combo/ })).toBeTruthy();
    // 2+ itens: cards recolhidos em 1 linha; abrir o primeiro
    fireEvent.click(screen.getAllByRole("button", { name: "Expandir suplemento" })[0]);
    fireEvent.click(screen.getAllByLabelText(/Incluir na cotação\/compra/)[0]);
    expect(last()[0].needsPurchase).toBe(false);
  });
});
