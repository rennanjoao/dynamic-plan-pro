import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import FoodmapsDialog from "../FoodmapsDialog";

describe("Guia FODMAPs", () => {
  it("mostra a regra geral e os 3 grupos revisados", async () => {
    render(<FoodmapsDialog />);
    await userEvent.click(screen.getByRole("button", { name: /FODMAPs/ }));
    expect(await screen.findByTestId("fodmap-rule")).toHaveTextContent("reduza a quantidade ou pause o item");
    const low = screen.getByTestId("fodmap-group-low");
    expect(low).toHaveTextContent("alface, rúcula, agrião, espinafre");
    expect(low).not.toHaveTextContent("Brócolis");
    expect(screen.getByTestId("fodmap-group-dose")).toHaveTextContent("Brócolis");
    const high = within(screen.getByTestId("fodmap-group-high"));
    expect(high.getByText(/Cebola, crua ou cozida/)).toBeTruthy();
    expect(high.getByText(/Alho, inclusive dourado/)).toBeTruthy();
    expect(high.getByText(/Couve-flor/)).toBeTruthy();
  });
});
