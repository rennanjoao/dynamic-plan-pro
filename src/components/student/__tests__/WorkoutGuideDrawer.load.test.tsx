import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WorkoutGuideDrawer, WorkoutRulesContent } from "../WorkoutGuideDrawer";

describe("Como ler meu treino — como subir a carga", () => {
  it("o guia sem periodização explica como subir a carga", async () => {
    render(<WorkoutGuideDrawer />);
    await userEvent.click(screen.getByRole("button", { name: /Como ler meu treino/ }));
    const item = await screen.findByTestId("guide-load-item");
    expect(item).toHaveTextContent("4. Como subir a carga");
    await userEvent.click(within(item).getByRole("button", { name: /Como subir a carga/ }));
    expect(item).toHaveTextContent("Encontre a carga");
    expect(item).toHaveTextContent("Suba o peso");
    expect(item).toHaveTextContent("faixa de repetições que está na sua ficha");
  });

  it("na aba Regras do guia de periodização não repete (lá tem aba própria)", () => {
    render(<WorkoutRulesContent />);
    expect(screen.queryByTestId("guide-load-item")).toBeNull();
  });
});
