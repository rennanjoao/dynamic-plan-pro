/**
 * StructuredMealsViewer.options.test.tsx
 *
 * Regras da dieta do aluno:
 *  - cada "Opção N" é uma refeição COMPLETA: seletor no topo da refeição, escolha vale só no dia
 *    (fica no aparelho) e o placar de macros acompanha a opção escolhida;
 *  - o aluno lê gramas redondas (de 5 em 5); medidas digitadas pelo coach ("2 unidades") ficam como estão;
 *  - trocas são discretas (sem tela por cima): 1 troca = botão direto; várias (frutas) = lista pequena na linha;
 *  - a mesma fruta nunca aparece duas vezes no prato.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import StructuredMealsViewer from "@/components/student/StructuredMealsViewer";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: "student-1" } } } }) },
  },
}));

vi.mock("@/hooks/useMealCheckins", () => ({
  useMealCheckins: () => ({ checked: [], toggle: vi.fn(), doneCount: 0, progressPct: 0 }),
}));

const food = (name: string, weight: string, extra: Record<string, unknown> = {}) => ({
  name, baseName: name, isTaco: true, weight, ...extra,
});

function payloadOf(meals: any[]): any {
  return {
    setup: { carbCycle: false },
    macros: { calories: 2200, protein: 160, carbs: 250, fat: 55, water: 3, goal: "hipertrofia" },
    guidelines: { training: "", diet: "", weekOrganization: "", supplementation: "" },
    workouts: [],
    meals,
    carbCycle: {},
    carbCycleNotes: {},
    carbCycleHighPct: 15,
    carbCycleLowPct: 15,
    cardio: [],
    supplements: [],
    supplementCombos: [],
    periodization: { enabled: false, weeks: [], overrides: {} },
    weekDays: {},
    restNotes: "",
  };
}

const lunch = () => ({
  name: "Almoço",
  time: "12:30",
  macros: { carbs: 0, protein: 0, fat: 0 },
  options: [
    { kind: "carb", title: "Opção 1", items: [food("Arroz branco (cru)", "100g")] },
    { kind: "carb", title: "Opção 2", items: [food("Tapioca (goma hidratada/pronta)", "112g")] },
    { kind: "protein", title: "Opção 1", items: [food("Frango peito s/ pele (cru)", "150g")] },
    { kind: "protein", title: "Opção 2", items: [food("Ovo de galinha inteiro (cozido)", "2 unidades")] },
    { kind: "fat", title: "Opção 1", items: [food("Azeite de oliva extra virgem", "10ml")] },
  ],
});

const fruitSnack = () => ({
  name: "Lanche",
  time: "12:30",
  macros: { carbs: 0, protein: 0, fat: 0 },
  options: [
    { kind: "carb", title: "Opção 1", items: [food("Banana prata (crua)", "100g"), food("Mamão papaia", "150g")] },
  ],
});

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

/** Renderiza e espera o aluno ser identificado (getSession), como acontece no app. */
async function renderViewer(payload: any) {
  const utils = render(<StructuredMealsViewer payload={payload} />, { wrapper });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return utils;
}

const rowOf = (name: string) => screen.getByText(name).closest("li") as HTMLElement;
const energy = () => parseInt(screen.getByText("Energia").parentElement!.textContent ?? "", 10);

beforeEach(() => {
  try { localStorage.clear(); } catch { /* noop */ }
  // Só a data é falsa (12:00 → a refeição das 12:30 é a atual e abre sozinha); timers reais p/ waitFor.
  vi.useFakeTimers({ now: new Date(2026, 7, 7, 12, 0, 0), toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Opção da refeição = refeição completa", () => {
  it("mostra o seletor com 2 opções, a explicação e a Opção 1 marcada", async () => {
    await renderViewer(payloadOf([lunch()]));
    const group = screen.getByRole("radiogroup", { name: /opção da refeição/i });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("aria-checked", "false");
    expect(radios[0].textContent).toMatch(/Arroz branco \+ Frango peito s\/ pele/);
    expect(radios[1].textContent).toMatch(/Tapioca \+ Ovo de galinha inteiro/);
    expect(screen.getByText(/Cada opção é uma refeição completa/)).toBeInTheDocument();
  });

  it("só aparece quando há mais de uma opção", async () => {
    const single = { ...lunch(), options: lunch().options.filter((o) => o.title === "Opção 1") };
    await renderViewer(payloadOf([single]));
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("Opção 1 mostra só os alimentos dela; a Opção 2 troca a refeição inteira", async () => {
    await renderViewer(payloadOf([lunch()]));
    expect(screen.getByText("Arroz branco (cru)")).toBeInTheDocument();
    expect(screen.getByText("Frango peito s/ pele (cru)")).toBeInTheDocument();
    expect(screen.queryByText("Tapioca (goma hidratada/pronta)")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    expect(screen.queryByText("Arroz branco (cru)")).not.toBeInTheDocument();
    expect(screen.queryByText("Frango peito s/ pele (cru)")).not.toBeInTheDocument();
    expect(screen.getByText("Tapioca (goma hidratada/pronta)")).toBeInTheDocument();
    expect(screen.getByText("Ovo de galinha inteiro (cozido)")).toBeInTheDocument();
    // grupo sem Opção 2 (gordura) repete a Opção 1 dele
    expect(screen.getByText("Azeite de oliva extra virgem")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Opção 2/ })).toHaveAttribute("aria-checked", "true");
  });

  it("o placar de macros acompanha a opção escolhida", async () => {
    await renderViewer(payloadOf([lunch()]));
    const first = energy();
    expect(first).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    const second = energy();
    expect(second).toBeGreaterThan(0);
    expect(second).not.toBe(first);
    fireEvent.click(screen.getByRole("radio", { name: /Opção 1/ }));
    expect(energy()).toBe(first);
  });

  it("a escolha do dia fica guardada no aparelho (volta ao reabrir o app)", async () => {
    const { unmount } = await renderViewer(payloadOf([lunch()]));
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    unmount();

    await renderViewer(payloadOf([lunch()]));
    await waitFor(() => expect(screen.getByRole("radio", { name: /Opção 2/ })).toHaveAttribute("aria-checked", "true"));
    expect(screen.getByText("Tapioca (goma hidratada/pronta)")).toBeInTheDocument();
  });

  it("escolha de outro dia não vale hoje", async () => {
    localStorage.setItem("diet_choices_student-1", JSON.stringify({ day: "2000-01-01", opt: { 0: 1 }, swap: {} }));
    await renderViewer(payloadOf([lunch()]));
    expect(screen.getByRole("radio", { name: /Opção 1/ })).toHaveAttribute("aria-checked", "true");
  });
});

describe("Gramas redondas e o que o coach digitou", () => {
  it("112 g aparece como 110 g; macros seguem exatos por baixo", async () => {
    await renderViewer(payloadOf([lunch()]));
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    const txt = rowOf("Tapioca (goma hidratada/pronta)").textContent!.replace(/\s+/g, " ");
    expect(txt).toMatch(/110\s?g/);
    expect(txt).not.toMatch(/112/);
  });

  it("'2 unidades' continua '2 unidades' (o aluno vê o que o coach digitou)", async () => {
    await renderViewer(payloadOf([lunch()]));
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    expect(rowOf("Ovo de galinha inteiro (cozido)").textContent).toMatch(/2 unidades/);
  });

  it("modo Cozido também arredonda (100 g cru × 2,7 = 270 g; 123 g → 125 g)", async () => {
    const p = payloadOf([{
      ...lunch(),
      options: [
        { kind: "carb", title: "Opção 1", items: [food("Arroz branco (cru)", "123g")] },
      ],
    }]);
    await renderViewer(p);
    expect(rowOf("Arroz branco (cru)").textContent).toMatch(/125\s?g/);
    fireEvent.click(screen.getByRole("button", { name: /^Cozido$/ }));
    // 123 × 2,7 = 332,1 → 330
    expect(rowOf("Arroz branco (cozido)").textContent).toMatch(/330\s?g/);
  });
});

describe("Trocas discretas", () => {
  it("1 troca = botão direto; trocar mostra 'trocado' e dá para voltar", async () => {
    const p = payloadOf([{
      ...lunch(),
      options: [
        {
          kind: "carb", title: "Opção 1",
          items: [food("Arroz branco (cru)", "100g", { substitution: food("Macarrão de trigo comum (cru)", "100g") })],
        },
      ],
    }]);
    await renderViewer(p);
    const chip = screen.getByRole("button", { name: /ou Macarrão de trigo comum \(cru\) · 100 g/ });
    fireEvent.click(chip);
    expect(screen.getByText("trocado")).toBeInTheDocument();
    expect(screen.queryByText("Arroz branco (cru)")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /voltar para Arroz branco \(cru\) · 100 g/ }));
    expect(screen.queryByText("trocado")).not.toBeInTheDocument();
    expect(screen.getByText("Arroz branco (cru)")).toBeInTheDocument();
  });

  it("fruta: lista pequena na própria linha com o peso equivalente arredondado, sem tela por cima", async () => {
    const p = payloadOf([{ ...fruitSnack(), options: [{ kind: "carb", title: "Opção 1", items: [food("Banana prata (crua)", "100g")] }] }]);
    await renderViewer(p);
    expect(screen.queryByRole("group", { name: "Trocar por" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /ou outra fruta · 6 opções/ }));
    const list = screen.getByRole("group", { name: "Trocar por" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // banana 100 g (23,8 g de carbo) → morango 350 g, mamão 230 g, manga 185 g, pera 155 g, melancia 315 g, abacaxi 195 g
    const pills = within(list).getAllByRole("button").map((b) => b.textContent!.replace(/\s+/g, " "));
    expect(pills).toContain("Morango · 350 g");
    expect(pills).toContain("Mamão papaia · 230 g");
    expect(pills.some((t) => /^Manga palmer \/ tommy · 185 g$/.test(t))).toBe(true);
    expect(pills.some((t) => /^Banana prata \(crua\) · 100 g$/.test(t))).toBe(true);
    expect(pills).toHaveLength(7);
    // escolher fecha a lista e marca "trocado"
    fireEvent.click(within(list).getByRole("button", { name: /^Morango/ }));
    expect(screen.queryByRole("group", { name: "Trocar por" })).not.toBeInTheDocument();
    expect(screen.getByText("trocado")).toBeInTheDocument();
    expect(rowOf("Morango").textContent).toMatch(/350\s?g/);
  });

  it("banana + mamão na mesma refeição: cada um com seu seletor, sem repetir a fruta do outro", async () => {
    await renderViewer(payloadOf([fruitSnack()]));
    const bananaChip = within(rowOf("Banana prata (crua)")).getByRole("button", { name: /ou outra fruta · 5 opções/ });
    const mamaoChip = within(rowOf("Mamão papaia")).getByRole("button", { name: /ou outra fruta · 5 opções/ });

    fireEvent.click(bananaChip);
    let list = screen.getByRole("group", { name: "Trocar por" });
    const names = within(list).getAllByRole("button").map((b) => b.textContent!);
    expect(names.some((t) => t.startsWith("Mamão papaia"))).toBe(false); // o mamão já está no prato
    fireEvent.click(within(list).getByRole("button", { name: /^Morango/ }));

    // o mamão não pode oferecer o morango (agora no prato), mas já pode oferecer a banana
    fireEvent.click(within(rowOf("Mamão papaia")).getByRole("button", { name: /ou outra fruta/ }));
    list = screen.getByRole("group", { name: "Trocar por" });
    const mamaoOptions = within(list).getAllByRole("button").map((b) => b.textContent!);
    expect(mamaoOptions.some((t) => t.startsWith("Morango"))).toBe(false);
    expect(mamaoOptions.some((t) => t.startsWith("Banana prata (crua)"))).toBe(true);
    void mamaoChip;
  });

  it("voltar para a fruta prescrita pela própria lista", async () => {
    const p = payloadOf([{ ...fruitSnack(), options: [{ kind: "carb", title: "Opção 1", items: [food("Banana prata (crua)", "100g")] }] }]);
    await renderViewer(p);
    fireEvent.click(screen.getByRole("button", { name: /ou outra fruta/ }));
    fireEvent.click(within(screen.getByRole("group", { name: "Trocar por" })).getByRole("button", { name: /^Pera/ }));
    expect(screen.getByText("trocado")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /trocar de novo/ }));
    fireEvent.click(within(screen.getByRole("group", { name: "Trocar por" })).getByRole("button", { name: /^Banana prata/ }));
    expect(screen.queryByText("trocado")).not.toBeInTheDocument();
    expect(screen.getByText("Banana prata (crua)")).toBeInTheDocument();
  });

  it("o coach tirou frutas da lista: o aluno só vê as que sobraram (com peso equivalente)", async () => {
    const item = food("Banana prata (crua)", "100g", { substitutions: [food("Morango", ""), food("Pera (com casca)", "")] });
    const p = payloadOf([{ ...fruitSnack(), options: [{ kind: "carb", title: "Opção 1", items: [item] }] }]);
    await renderViewer(p);
    fireEvent.click(screen.getByRole("button", { name: /ou outra fruta · 2 opções/ }));
    const names = within(screen.getByRole("group", { name: "Trocar por" })).getAllByRole("button").map((b) => b.textContent!.replace(/\s+/g, " "));
    expect(names).toEqual(["Banana prata (crua) · 100 g", "Morango · 350 g", "Pera (com casca) · 155 g"]);
  });

  it("o coach fixou um peso na troca: vale o do coach, não o calculado", async () => {
    const item = food("Banana prata (crua)", "100g", { substitutions: [food("Morango", "300g")] });
    const p = payloadOf([{ ...fruitSnack(), options: [{ kind: "carb", title: "Opção 1", items: [item] }] }]);
    await renderViewer(p);
    expect(screen.getByRole("button", { name: /ou Morango · 300 g/ })).toBeInTheDocument();
  });
});

describe("Grupo direcionado a uma opção (ex.: gordura só na Opção 2)", () => {
  /** Almoço com gordura só na Opção 2: na Opção 1 ela não existe. */
  const fatOnlyInOption2 = () => ({ ...lunch(), optionHiddenKinds: { "0": ["fat"] } });

  it("escolhendo a Opção 1 a gordura some; escolhendo a Opção 2 ela aparece", async () => {
    await renderViewer(payloadOf([fatOnlyInOption2()]));
    expect(screen.getByText("Arroz branco (cru)")).toBeInTheDocument();
    expect(screen.queryByText("GORDURA")).not.toBeInTheDocument();
    expect(screen.queryByText("Azeite de oliva extra virgem")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    expect(screen.getByText("GORDURA")).toBeInTheDocument();
    expect(screen.getByText("Azeite de oliva extra virgem")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Opção 1/ }));
    expect(screen.queryByText("GORDURA")).not.toBeInTheDocument();
    expect(screen.queryByText("Azeite de oliva extra virgem")).not.toBeInTheDocument();
  });

  it("sem direcionamento nada muda: a gordura repete nas duas opções", async () => {
    await renderViewer(payloadOf([lunch()]));
    expect(screen.getByText("Azeite de oliva extra virgem")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    expect(screen.getByText("Azeite de oliva extra virgem")).toBeInTheDocument();
  });

  it("o placar de macros não soma a gordura da opção em que ela não vale", async () => {
    const plain = await renderViewer(payloadOf([lunch()]));
    const plainOpt1 = energy();
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    const plainOpt2 = energy();
    plain.unmount();

    await renderViewer(payloadOf([fatOnlyInOption2()]));
    expect(energy()).toBeLessThan(plainOpt1); // Opção 1 sem o azeite
    fireEvent.click(screen.getByRole("radio", { name: /Opção 2/ }));
    expect(energy()).toBe(plainOpt2); // Opção 2 continua igual (azeite incluso)
  });

  it("o nome da opção no seletor segue o que aparece nela", async () => {
    await renderViewer(payloadOf([fatOnlyInOption2()]));
    const radios = within(screen.getByRole("radiogroup", { name: /opção da refeição/i })).getAllByRole("radio");
    expect(radios[0].textContent).toMatch(/Arroz branco \+ Frango peito/);
    expect(radios[0].textContent).not.toMatch(/Azeite/);
  });

  it("nunca deixa uma opção vazia: se o direcionamento tirasse tudo, é ignorado", async () => {
    const all = { ...lunch(), optionHiddenKinds: { "0": ["carb", "protein", "fat"] } };
    await renderViewer(payloadOf([all]));
    expect(screen.getByText("Arroz branco (cru)")).toBeInTheDocument();
    expect(screen.getByText("Frango peito s/ pele (cru)")).toBeInTheDocument();
  });

  it("com uma opção só o direcionamento não vale (nada some)", async () => {
    const single = {
      ...lunch(),
      options: lunch().options.filter((o) => o.title === "Opção 1"),
      optionHiddenKinds: { "0": ["fat"] },
    };
    await renderViewer(payloadOf([single]));
    expect(screen.getByText("Azeite de oliva extra virgem")).toBeInTheDocument();
  });
});
