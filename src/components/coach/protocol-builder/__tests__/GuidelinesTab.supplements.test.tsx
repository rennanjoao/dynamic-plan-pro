import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/coach/GuidelinesTemplateQuickPicker", () => ({ GuidelinesTemplateQuickPicker: () => null }));
vi.mock("../ModelsMenu", () => ({ ModelsMenu: () => null }));

import { GuidelinesTab } from "../GuidelinesTab";

const FORMULA = "Vitamina D3 12.000 UI + Vitamina K2 MK7 300 mcg";

const makePayload = (supplements: unknown[], extra: Record<string, unknown> = {}) =>
  ({ guidelines: { training: "", diet: "", weekOrganization: "", supplementation: "" }, meals: [], supplements, supplementCombos: [], ...extra }) as never;

function setup(supplements: unknown[]) {
  const setPayload = vi.fn();
  render(<GuidelinesTab payload={makePayload(supplements)} setPayload={setPayload} />);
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
    expect(last()[0].posology).toBeUndefined(); // dose legada "5g" já aparece como posologia: nada é sobrescrito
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
