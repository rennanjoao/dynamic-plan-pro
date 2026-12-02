import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/coach/GuidelinesTemplateQuickPicker", () => ({ GuidelinesTemplateQuickPicker: () => null }));
vi.mock("../ModelsMenu", () => ({ ModelsMenu: () => null }));

import { GuidelinesTab } from "../GuidelinesTab";

const makePayload = () =>
  ({
    guidelines: { training: "Falha só na última série.", diet: "", weekOrganization: "", supplementation: "" },
    meals: [],
    supplements: [],
    supplementCombos: [],
    showGuidelines: false,
  }) as never;

const renderTab = (setPayload = vi.fn()) => {
  render(<GuidelinesTab payload={makePayload()} setPayload={setPayload} />);
  return setPayload;
};

describe("Chave de visibilidade da Diretriz de treino removida", () => {
  it("não mostra a chave nem nenhum switch de visibilidade", () => {
    renderTab();
    expect(screen.queryByText(/Mostrar a Diretriz de treino/)).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("continua salvando o texto das diretrizes de treino", () => {
    const setPayload = renderTab();
    fireEvent.click(screen.getByText("Diretrizes de treino"));
    const area = document.querySelector("textarea") as HTMLTextAreaElement;
    fireEvent.change(area, { target: { value: "Falha técnica só na última série." } });
    const last = setPayload.mock.calls.at(-1)?.[0] as { guidelines: Record<string, string> } | undefined;
    expect(last?.guidelines.training).toBe("Falha técnica só na última série.");
  });
});
