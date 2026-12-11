/**
 * DietTab.optionGroups.test.tsx
 *
 * "Aparece em: Op 1 / Op 2" no editor do coach: o coach escolhe em quais opções da refeição cada
 * grupo (ex.: gordura) aparece para o aluno.
 *  - só aparece quando a refeição tem 2+ opções e o grupo tem alimento;
 *  - desmarcar grava `optionHiddenKinds`; marcar de novo limpa o campo;
 *  - a opção nunca fica sem grupo (o último fica travado).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: "c1" } } } }) } },
}));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [] }) }) }) }) } }));
vi.mock("@/components/coach/DietTemplateQuickPicker", () => ({ DietTemplateQuickPicker: () => null }));

import { DietTab } from "../protocol-builder/DietTab";
import { ProtocolPayloadSchema, type ProtocolPayload } from "@/lib/protocolSchema";

const taco = (name: string, weight: string) => ({
  name, baseName: name, isTaco: true, weight, rawWeight: parseFloat(weight) || 0,
});

const lunchOptions = (twoOptions: boolean) => [
  { kind: "carb", title: "Opção 1", items: [taco("Arroz branco (cru)", "100g")] },
  ...(twoOptions ? [{ kind: "carb", title: "Opção 2", items: [taco("Macarrão de trigo comum (cru)", "100g")] }] : []),
  { kind: "protein", title: "Opção 1", items: [taco("Frango peito s/ pele (cru)", "150g")] },
  { kind: "fat", title: "Opção 1", items: [taco("Azeite de oliva extra virgem", "10ml")] },
];

function payloadWith(twoOptions: boolean, extra: Record<string, unknown> = {}): ProtocolPayload {
  return ProtocolPayloadSchema.parse({
    setup: { split: "ABC", mealsCount: 2, carbCycle: false },
    meals: [{ __id: "m1", name: "Almoço", time: "12:00", options: lunchOptions(twoOptions), ...extra }],
  });
}

const spy = vi.fn();
function Harness({ twoOptions, extra }: { twoOptions: boolean; extra?: Record<string, unknown> }) {
  const [p, setP] = useState(() => payloadWith(twoOptions, extra));
  return <DietTab payload={p} setPayload={(n) => { spy(n); setP(n); }} />;
}
const lastMeal = () => (spy.mock.calls.at(-1)![0] as ProtocolPayload).meals[0] as any;

async function open(twoOptions: boolean, extra?: Record<string, unknown>) {
  render(<Harness twoOptions={twoOptions} extra={extra} />);
  await screen.findByTestId("food-0-carb-0-0"); // uma refeição só abre sozinha
}

describe("Editor: 'Aparece em' por grupo", () => {
  beforeEach(() => spy.mockClear());

  it("com uma opção só não mostra nada (não há para onde direcionar)", async () => {
    await open(false);
    expect(screen.queryByTestId("appear-0-fat")).toBeNull();
  });

  it("com 2 opções cada grupo com alimento mostra Op 1 / Op 2, todas marcadas", async () => {
    await open(true);
    for (const kind of ["carb", "protein", "fat"]) {
      expect(screen.getByTestId(`appear-0-${kind}`)).toBeInTheDocument();
      expect(screen.getByTestId(`appear-0-${kind}-0`)).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId(`appear-0-${kind}-1`)).toHaveAttribute("aria-pressed", "true");
    }
    expect(screen.queryByTestId("appear-0-fat-2")).toBeNull();
    expect(screen.queryByTestId("directed-0-fat")).toBeNull();
    expect(spy).not.toHaveBeenCalled(); // só mostrar não grava nada
  });

  it("desmarcar a Op 1 da gordura grava o direcionamento e mostra o selo 'só na Op 2'", async () => {
    await open(true);
    await userEvent.click(screen.getByTestId("appear-0-fat-0"));
    expect(lastMeal().optionHiddenKinds).toEqual({ "0": ["fat"] });
    expect(screen.getByTestId("appear-0-fat-0")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("appear-0-fat-1")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("directed-0-fat").textContent).toBe("só na Op 2");
    // os outros grupos continuam em tudo
    expect(screen.getByTestId("appear-0-carb-0")).toHaveAttribute("aria-pressed", "true");
  });

  it("marcar de novo limpa o campo do protocolo", async () => {
    await open(true);
    await userEvent.click(screen.getByTestId("appear-0-fat-0"));
    await userEvent.click(screen.getByTestId("appear-0-fat-0"));
    expect(lastMeal().optionHiddenKinds).toBeUndefined();
    expect(screen.queryByTestId("directed-0-fat")).toBeNull();
  });

  it("protocolo que já vem direcionado abre com o estado certo", async () => {
    await open(true, { optionHiddenKinds: { "1": ["fat"] } });
    expect(screen.getByTestId("appear-0-fat-0")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("appear-0-fat-1")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("directed-0-fat").textContent).toBe("só na Op 1");
  });

  it("a opção nunca fica vazia: o último grupo dela fica travado", async () => {
    await open(true, { optionHiddenKinds: { "0": ["carb", "fat"] } });
    // Op 1 só tem a proteína: tirar a proteína da Op 1 esvaziaria a opção
    const lastOne = screen.getByTestId("appear-0-protein-0");
    expect(lastOne).toBeDisabled();
    expect(lastOne.getAttribute("title")).toMatch(/pelo menos um grupo/);
    // na Op 2 ela pode sair
    expect(screen.getByTestId("appear-0-protein-1")).not.toBeDisabled();
  });
});
