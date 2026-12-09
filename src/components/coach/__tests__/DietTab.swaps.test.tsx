/**
 * DietTab.swaps.test.tsx
 *
 * Trocas do alimento no editor do coach:
 *  - fruta da lista pronta já mostra as outras frutas (automático), com o peso que o aluno verá;
 *  - o coach tira (✕), fixa um peso, volta ao automático ou restaura a lista;
 *  - a lista é gravada em `substitutions`; a `substitution` antiga é absorvida na primeira edição.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: "c1" } } } }) } },
}));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: [] }) }) }) }) } }));
vi.mock("@/components/coach/DietTemplateQuickPicker", () => ({ DietTemplateQuickPicker: () => null }));

import { DietTab } from "../protocol-builder/DietTab";
import { ProtocolPayloadSchema, type ProtocolPayload } from "@/lib/protocolSchema";

const taco = (name: string, weight: string, extra: Record<string, unknown> = {}) => ({
  name, baseName: name, isTaco: true, weight, rawWeight: parseFloat(weight) || 0, ...extra,
});

function payloadWith(items: unknown[]): ProtocolPayload {
  return ProtocolPayloadSchema.parse({
    setup: { split: "ABC", mealsCount: 2, carbCycle: false },
    meals: [{ __id: "m1", name: "Lanche", time: "10:00", options: [{ kind: "carb", title: "Opção 1", items }] }],
  });
}

const spy = vi.fn();
function Harness({ items }: { items: unknown[] }) {
  const [p, setP] = useState(() => payloadWith(items));
  return <DietTab payload={p} setPayload={(n) => { spy(n); setP(n); }} />;
}
const lastItem = () => (spy.mock.calls.at(-1)![0] as ProtocolPayload).meals[0].options[0].items[0] as any;

/** Com uma refeição só, ela já abre sozinha. */
async function open(items: unknown[]) {
  render(<Harness items={items} />);
  await screen.findByTestId("food-0-carb-0-0");
}

describe("Editor de trocas do coach", () => {
  beforeEach(() => spy.mockClear());

  it("fruta da lista: mostra as outras 6 frutas, automáticas, com o peso equivalente", async () => {
    await open([taco("Banana prata (crua)", "100g")]);
    const editor = screen.getByTestId("swaps-editor");
    expect(within(editor).getByText(/automático: as outras frutas da lista/)).toBeInTheDocument();
    const chips = within(screen.getByTestId("swap-chips"));
    expect(chips.getByRole("button", { name: "Editar troca Morango" }).textContent).toMatch(/Morango\s+≈ 350 g/);
    expect(chips.getByRole("button", { name: "Editar troca Mamão papaia" }).textContent).toMatch(/≈ 230 g/);
    expect(chips.getAllByRole("button", { name: /^Editar troca/ })).toHaveLength(6);
    expect(spy).not.toHaveBeenCalled(); // só mostrar não grava nada
  });

  it("alimento que não é fruta e sem troca: sem bloco de trocas", async () => {
    await open([taco("Arroz branco (cru)", "100g")]);
    expect(screen.queryByTestId("swaps-editor")).toBeNull();
  });

  it("✕ tira uma fruta: grava a lista sem ela (sem marca interna) e libera 'Restaurar'", async () => {
    await open([taco("Banana prata (crua)", "100g")]);
    await userEvent.click(screen.getByRole("button", { name: "Remover troca Morango" }));
    const it = lastItem();
    expect(it.substitutions).toHaveLength(5);
    expect(it.substitutions.map((s: any) => s.name)).not.toContain("Morango");
    expect(it.substitutions.every((s: any) => !("auto" in s))).toBe(true);
    expect(it.substitution).toBeUndefined();
    expect(screen.getAllByRole("button", { name: /^Editar troca/ })).toHaveLength(5);

    await userEvent.click(screen.getByRole("button", { name: /Restaurar frutas automáticas/ }));
    expect(lastItem().substitutions).toBeUndefined();
    expect(screen.getAllByRole("button", { name: /^Editar troca/ })).toHaveLength(6);
  });

  it("tirar todas as frutas deixa o alimento sem trocas, e dá para restaurar", async () => {
    await open([taco("Banana prata (crua)", "100g", { substitutions: [taco("Pera (com casca)", "")] })]);
    await userEvent.click(screen.getByRole("button", { name: "Remover troca Pera (com casca)" }));
    expect(lastItem().substitutions).toEqual([]);
    expect(screen.getByRole("button", { name: /Restaurar frutas automáticas/ })).toBeInTheDocument();
  });

  it("fixar um peso: vale o do coach; longe do equivalente avisa e oferece o automático", async () => {
    await open([taco("Banana prata (crua)", "100g")]);
    await userEvent.click(screen.getByRole("button", { name: "Editar troca Morango" }));
    const editor = within(screen.getByTestId("swaps-editor"));
    expect(editor.getByTestId("swap-auto-hint").textContent).toMatch(/Automático: o aluno vê ≈ 350 g/);
    const qty = editor.getByLabelText("Quantidade");
    expect(qty).toHaveAttribute("placeholder", "vazio = automático");

    await userEvent.type(qty, "300g");
    const morango = lastItem().substitutions.find((s: any) => s.name === "Morango");
    expect(morango.weight).toMatch(/300\s?g/);
    expect(editor.getByTestId("swap-far-hint").textContent).toMatch(/seria ≈ 350 g/);

    await userEvent.click(editor.getByRole("button", { name: "Usar automático" }));
    expect(lastItem().substitutions.find((s: any) => s.name === "Morango").weight).toBe("");
    expect(editor.queryByTestId("swap-far-hint")).toBeNull();
  });

  it("peso fixo perto do equivalente não gera aviso", async () => {
    await open([taco("Banana prata (crua)", "100g")]);
    await userEvent.click(screen.getByRole("button", { name: "Editar troca Morango" }));
    const editor = within(screen.getByTestId("swaps-editor"));
    await userEvent.type(editor.getByLabelText("Quantidade"), "350g");
    expect(editor.queryByTestId("swap-far-hint")).toBeNull();
  });

  it("troca no formato antigo (`substitution`) aparece e é absorvida na lista ao editar", async () => {
    await open([taco("Arroz branco (cru)", "100g", { substitution: taco("Macarrão de trigo comum (cru)", "100g") })]);
    const chip = screen.getByRole("button", { name: "Editar troca Macarrão de trigo comum (cru)" });
    expect(chip.textContent).toMatch(/100g \(fixo\)/);
    await userEvent.click(screen.getByRole("button", { name: "Remover troca Macarrão de trigo comum (cru)" }));
    const it = lastItem();
    expect(it.substitutions).toEqual([]);
    expect(it.substitution).toBeUndefined();
  });

  it("'Adicionar substituição' numa fruta traz as automáticas para a lista e soma uma linha em branco", async () => {
    await open([taco("Banana prata (crua)", "100g")]);
    await userEvent.click(screen.getByTestId("food-0-carb-0-0-menu"));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Adicionar substituição/ }));
    const it = lastItem();
    expect(it.substitutions).toHaveLength(7); // 6 frutas + 1 em branco
    expect(it.substitutions.at(-1).name).toBe("");
  });
});
