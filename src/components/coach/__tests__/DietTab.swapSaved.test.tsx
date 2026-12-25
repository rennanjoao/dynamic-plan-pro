// Menu ⋯ → "Trocar por refeição salva": prévia, troca no mesmo lugar e "Desfazer".
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const toast = vi.hoisted(() => ({ success: vi.fn(() => 1), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: "c1" } } } }) } },
}));
vi.mock("@/integrations/supabase/untyped", () => {
  const item = (name: string, weight: string) => ({ name, baseName: name, weight, isTaco: true });
  const data = [{
    id: "t1", name: "Frango com batata doce", kind: "almoco",
    meal_data: {
      __id: "de-outro", name: "Jantar", time: "20:00",
      options: [
        { kind: "carb", title: "Opção 1", items: [item("Batata doce (crua)", "100g")] },
        { kind: "protein", title: "Opção 1", items: [item("Frango peito s/ pele (grelhado)", "90g")] },
      ],
    },
  }];
  return { sb: { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data }) }) }) }) } };
});
vi.mock("@/components/coach/DietTemplateQuickPicker", () => ({ DietTemplateQuickPicker: () => null }));

import { DietTab } from "../protocol-builder/DietTab";
import { ProtocolPayloadSchema, type ProtocolPayload } from "@/lib/protocolSchema";

const food = (name: string, weight: string) => ({ name, baseName: name, weight, isTaco: true });
function payload(): ProtocolPayload {
  return ProtocolPayloadSchema.parse({
    setup: { split: "ABC", mealsCount: 2, carbCycle: false },
    meals: [
      { __id: "m1", name: "Café", time: "07:00", options: [{ kind: "carb", title: "Opção 1", items: [food("Aveia em flocos", "40g")] }] },
      {
        __id: "m2", name: "Almoço", time: "12:30",
        options: [
          { kind: "carb", title: "Opção 1", items: [food("Arroz branco (cru)", "80g")] },
          { kind: "protein", title: "Opção 1", items: [food("Frango peito s/ pele (grelhado)", "150g")] },
        ],
      },
    ],
  });
}

const spy = vi.fn();
function Harness() {
  const [p, setP] = useState(payload);
  return <DietTab payload={p} setPayload={(n) => { spy(n); setP(n); }} />;
}
const lastPayload = () => spy.mock.calls.at(-1)![0] as ProtocolPayload;

async function openSwap() {
  await userEvent.click(screen.getByTestId("meal-menu-1"));
  await userEvent.click(await screen.findByText("Trocar por refeição salva"));
  await userEvent.click(await screen.findByText("Frango com batata doce"));
}

describe("Trocar por refeição salva", () => {
  beforeEach(() => { spy.mockClear(); toast.success.mockClear(); });

  it("mostra a prévia sem mexer na dieta até confirmar", async () => {
    render(<Harness />);
    await openSwap();
    expect(screen.getByTestId("swap-preview")).toBeInTheDocument();
    expect(screen.getByTestId("swap-quantities").textContent).toContain("Batata doce (crua)");
    expect(screen.getByTestId("swap-row-protein")).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
  });

  it("troca no mesmo lugar, mantendo nome e horário e o resto da dieta", async () => {
    render(<Harness />);
    await openSwap();
    await userEvent.click(screen.getByTestId("swap-confirm"));
    const next = lastPayload();
    expect(next.meals).toHaveLength(2);
    expect(next.meals[0]).toEqual(payload().meals[0]);
    expect(next.meals[1]).toMatchObject({ name: "Almoço", time: "12:30" });
    const names = next.meals[1].options.flatMap((o) => o.items.map((i) => i.baseName));
    expect(names).toEqual(["Batata doce (crua)", "Frango peito s/ pele (grelhado)"]);
    expect(next.meals[1].options[0].items[0].weight).not.toBe("100g");
    expect(screen.queryByTestId("swap-preview")).toBeNull();
  });

  it("'Desfazer' devolve a refeição que estava antes", async () => {
    render(<Harness />);
    await openSwap();
    await userEvent.click(screen.getByTestId("swap-confirm"));
    const [, options] = toast.success.mock.calls[0] as unknown as [string, { action: { label: string; onClick: () => void } }];
    expect(options.action.label).toBe("Desfazer");
    act(() => options.action.onClick());
    expect(lastPayload().meals[1]).toEqual(payload().meals[1]);
  });
});
