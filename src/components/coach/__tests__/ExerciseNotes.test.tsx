import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

const h = vi.hoisted(() => ({
  upserts: [] as unknown[][],
  deletes: [] as string[][],
  selectError: null as null | { message: string },
  selects: 0,
  rx: null as null | Record<string, string>,
  library: [
    { key: "supino_reto", displayName: "Supino reto", url: "u1" },
    { key: "remada_curvada", displayName: "Remada curvada", url: "u2" },
    { key: "crucifixo", displayName: "Crucifixo", url: "u3" },
  ],
}));

vi.mock("@/integrations/supabase/untyped", () => ({
  sb: {
    from: () => ({
      select: () => ({ eq: async () => { h.selects++; return h.selectError ? { data: null, error: h.selectError } : { data: [], error: null }; } }),
      upsert: async (rows: unknown[]) => { h.upserts.push(rows); return { error: null }; },
      delete: () => ({ eq: () => ({ in: async (_c: string, keys: string[]) => { h.deletes.push(keys); return { error: null }; } }) }),
    }),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/exerciseLibrary", async (orig) => ({
  ...(await orig<typeof import("@/lib/exerciseLibrary")>()),
  searchExerciseLibrary: async (q: string) => h.library.filter((i) => i.displayName.toLowerCase().startsWith(q.trim().toLowerCase().slice(0, 3))),
  upsertExerciseClassification: async () => ({ ok: true }),
}));
vi.mock("@/lib/prescriptionMemory", async (orig) => ({
  ...(await orig<typeof import("@/lib/prescriptionMemory")>()),
  getLastPrescription: () => h.rx,
  loadCoachProfile: async () => {},
}));
vi.mock("@/hooks/useExerciseGif", () => ({ useExerciseGif: () => null }));
vi.mock("@/components/coach/ExerciseSubstitutesPopover", () => ({ ExerciseSubstitutesPopover: () => null }));
vi.mock("@/components/coach/MobilityTemplateBar", () => ({ MobilityTemplateBar: () => null }));
vi.mock("@/components/coach/WorkoutTemplateQuickPicker", () => ({ WorkoutTemplateQuickPicker: () => null }));
vi.mock("@/components/coach/PeriodizationTemplateQuickPicker", () => ({ PeriodizationTemplateQuickPicker: () => null }));
vi.mock("../WorkoutPeriodizationEditor", () => ({ default: () => null }));
vi.mock("../protocol-builder/WeeklyVolumeDashboard", () => ({ WeeklyVolumeDashboard: () => null }));
// Diálogo da biblioteca: um botão que "escolhe" a Mobilidade de quadril.
vi.mock("@/components/coach/CoachExerciseLibraryDialog", async () => {
  const React = await import("react");
  return {
    CoachExerciseLibraryDialog: (p: { open: boolean; onConfirm: (i: unknown[]) => void }) =>
      p.open ? React.createElement("button", { type: "button", onClick: () => p.onConfirm([{ key: "mob_quadril", displayName: "Mobilidade de quadril", url: "u" }]) }, "escolher-da-biblioteca") : null,
  };
});

import { toast } from "sonner";
import { ExerciseNoteInput } from "../protocol-builder/ExerciseNoteInput";
import {
  __resetExerciseNotes, __setExerciseNotes, fillDefaultNotes, findSavedNote, noteOnExerciseChange, useExerciseNotes,
} from "@/hooks/useExerciseNotes";
import { WorkoutsTab } from "../protocol-builder/WorkoutsTab";
import { ConfirmProvider } from "@/components/ConfirmProvider";
import { ProtocolPayloadSchema, type ProtocolPayload } from "@/lib/protocolSchema";

const MOB = "Respirar fundo, 3x de cada lado";
const M = (entries: [string, string][]) => new Map(entries.map(([k, v]) => [k, { notes: v, audioPath: null, name: null, updatedAt: null }]));
const lastToastAction = () => {
  const call = vi.mocked(toast.success).mock.calls.at(-1)!;
  return (call[1] as { action: { label: string; onClick: () => void } }).action;
};

beforeEach(() => {
  h.upserts = []; h.deletes = []; h.selectError = null; h.selects = 0; h.rx = null;
  vi.clearAllMocks();
  __resetExerciseNotes();
  __setExerciseNotes("c1", {});
});

describe("regras da observação padrão", () => {
  it("acha pela chave do GIF ou pelo nome", () => {
    const m = M([["mobilidade_de_quadril", "obs pelo nome"]]);
    expect(findSavedNote(m, { name: "Mobilidade de quadril", gifKey: "outra" })).toBe("obs pelo nome");
    expect(findSavedNote(m, { name: "Outra coisa" })).toBeNull();
  });

  it("a obs padrão acompanha o exercício, mas obs escrita à mão nunca é mexida", () => {
    const m = M([["supino_reto", "Escápulas encaixadas"], ["remada_curvada", "Puxar com o cotovelo"]]);
    const supino = { name: "Supino reto", gifKey: "supino_reto" };
    const remada = { name: "Remada curvada", gifKey: "remada_curvada" };
    const crucifixo = { name: "Crucifixo", gifKey: "crucifixo" };
    expect(noteOnExerciseChange(m, "", null, supino)).toBe("Escápulas encaixadas"); // vazio → padrão
    expect(noteOnExerciseChange(m, "Escápulas encaixadas", supino, remada)).toBe("Puxar com o cotovelo"); // troca junto
    expect(noteOnExerciseChange(m, "Escápulas encaixadas", supino, crucifixo)).toBe(""); // novo sem padrão → limpa
    expect(noteOnExerciseChange(m, "Cuidado com o ombro esquerdo", supino, remada)).toBeNull(); // à mão: mantém
    expect(noteOnExerciseChange(m, "", null, crucifixo)).toBeNull(); // nada a fazer
  });

  it("modelo de treino: só completa a obs vazia (a obs do modelo tem prioridade)", () => {
    const m = M([["supino_reto", "Escápulas encaixadas"]]);
    const out = fillDefaultNotes([
      { name: "Supino reto", gifKey: "supino_reto", notes: "" },
      { name: "Supino reto", gifKey: "supino_reto", notes: "Obs do modelo" },
      { name: "Crucifixo", notes: "" },
    ], m);
    expect(out.map((e) => e.notes)).toEqual(["Escápulas encaixadas", "Obs do modelo", ""]);
  });

  it("falha ao carregar não vira 'sem observações' para sempre: tenta de novo depois", async () => {
    __resetExerciseNotes();
    h.selectError = { message: "rede" };
    const Probe = () => { const { data } = useExerciseNotes("c9"); return <span data-testid="n">{data?.size ?? 0}</span>; };
    const first = render(<Probe />);
    await waitFor(() => expect(h.selects).toBe(1));
    first.unmount();
    h.selectError = null;
    const now = Date.now();
    const spy = vi.spyOn(Date, "now").mockReturnValue(now + 31_000);
    render(<Probe />);
    await waitFor(() => expect(h.selects).toBe(2));
    spy.mockRestore();
  });
});

describe("campo Obs com marcador", () => {
  function Field({ init, ex = { name: "Mobilidade de quadril", gifKey: "mob_quadril" } }: { init: string; ex?: { name: string; gifKey?: string } }) {
    const [v, setV] = useState(init);
    return <ExerciseNoteInput coachId="c1" exercise={ex} value={v} onChange={setV} />;
  }

  it("salva como padrão (pela chave do GIF e pelo nome) e o Desfazer remove", async () => {
    render(<Field init={MOB} />);
    const btn = screen.getByTestId("exercise-note-default");
    expect(btn.getAttribute("data-state-note")).toBe("none");
    await userEvent.click(btn);
    expect(h.upserts[0]).toEqual([
      { coach_id: "c1", exercise_key: "mob_quadril", exercise_name: "Mobilidade de quadril", notes: MOB },
      { coach_id: "c1", exercise_key: "mobilidade_de_quadril", exercise_name: "Mobilidade de quadril", notes: MOB },
    ]);
    expect(screen.getByTestId("exercise-note-default").getAttribute("aria-pressed")).toBe("true");
    const undo = lastToastAction();
    expect(undo.label).toBe("Desfazer");
    await act(async () => { undo.onClick(); });
    expect(h.deletes[0]).toEqual(["mob_quadril", "mobilidade_de_quadril"]);
  });

  it("obs igual à padrão: clique remove o padrão e o Desfazer devolve", async () => {
    __setExerciseNotes("c1", { mob_quadril: MOB, mobilidade_de_quadril: MOB });
    render(<Field init={MOB} />);
    await userEvent.click(screen.getByTestId("exercise-note-default"));
    expect(h.deletes[0]).toEqual(["mob_quadril", "mobilidade_de_quadril"]);
    await act(async () => { lastToastAction().onClick(); });
    expect(h.upserts[0]).toHaveLength(2);
    expect((h.upserts[0][0] as { notes: string }).notes).toBe(MOB);
  });

  it("campo vazio com padrão salvo: um clique usa a padrão (sem mexer no banco)", async () => {
    __setExerciseNotes("c1", { mob_quadril: MOB });
    render(<Field init="" />);
    const btn = screen.getByTestId("exercise-note-default");
    expect(btn.getAttribute("data-state-note")).toBe("empty-with-default");
    await userEvent.click(btn);
    expect(screen.getByRole("textbox", { name: "Observação" })).toHaveProperty("value", MOB);
    expect(h.upserts).toHaveLength(0);
  });

  it("obs diferente da padrão: menu para usar a padrão ou salvar esta como padrão", async () => {
    __setExerciseNotes("c1", { mob_quadril: MOB });
    render(<Field init="Só lado direito hoje" />);
    expect(screen.getByTestId("exercise-note-default").getAttribute("data-state-note")).toBe("differs");
    await userEvent.click(screen.getByTestId("exercise-note-default"));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Usar a observação padrão/ }));
    expect(screen.getByRole("textbox", { name: "Observação" })).toHaveProperty("value", MOB);

    const input = screen.getByRole("textbox", { name: "Observação" });
    await userEvent.clear(input);
    await userEvent.type(input, "Amplitude sem dor");
    await userEvent.click(screen.getByTestId("exercise-note-default"));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Salvar esta como padrão/ }));
    expect((h.upserts[0][0] as { notes: string }).notes).toBe("Amplitude sem dor");
    await act(async () => { lastToastAction().onClick(); }); // desfazer volta a padrão antiga
    expect((h.upserts[1][0] as { notes: string }).notes).toBe(MOB);
  });

  it("obs grande demais: avisa e não salva cortada", async () => {
    render(<Field init={"x".repeat(501)} />);
    await userEvent.click(screen.getByTestId("exercise-note-default"));
    expect(toast.error).toHaveBeenCalled();
    expect(h.upserts).toHaveLength(0);
  });
});

describe("construtor de treino", () => {
  const exRow = (over: Record<string, unknown> = {}) => ({ __id: "x1", name: "", sets: "", reps: "", cadence: "", rest: "", notes: "", is_mobility: false, ...over });
  function renderTab(exercises: Array<Record<string, unknown>>) {
    const box: { last: ProtocolPayload | null } = { last: null };
    const initial = ProtocolPayloadSchema.parse({
      setup: { split: "A", mealsCount: 4, carbCycle: false },
      workouts: [{ key: "A", focus: "Peito", exercises }],
      weekDays: { seg: "A" },
    });
    function H() {
      const [p, setP] = useState(initial);
      return <ConfirmProvider><WorkoutsTab payload={p} setPayload={(x) => { box.last = x; setP(x); }} coachId="c1" /></ConfirmProvider>;
    }
    render(<H />);
    return { row: () => box.last!.workouts[0].exercises[0] as Record<string, unknown>, all: () => box.last!.workouts[0].exercises as Array<Record<string, unknown>> };
  }
  const pick = async (input: HTMLElement, typed: string, option: string) => {
    await userEvent.clear(input);
    await userEvent.type(input, typed);
    const opt = await screen.findByText(option, {}, { timeout: 2000 });
    await act(async () => { opt.closest("button")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); });
  };

  it("escolher da lista com memória de prescrição mantém nome, GIF, séries e a obs padrão", async () => {
    __setExerciseNotes("c1", { supino_reto: "Escápulas encaixadas" });
    h.rx = { sets: "4", reps: "8-10" };
    const t = renderTab([exRow()]);
    await pick(screen.getByPlaceholderText("Ex: Supino reto"), "Sup", "Supino reto");
    expect(t.row()).toMatchObject({ name: "Supino reto", gifKey: "supino_reto", sets: "4", reps: "8-10", notes: "Escápulas encaixadas" });
  });

  it("nome digitado livremente (fora da biblioteca) também recebe a obs padrão ao sair do campo", async () => {
    __setExerciseNotes("c1", { mobilidade_de_quadril_9090: MOB });
    const t = renderTab([exRow()]);
    await userEvent.type(screen.getByPlaceholderText("Ex: Supino reto"), "Mobilidade de quadril 90/90");
    await userEvent.tab();
    expect(t.row()).toMatchObject({ name: "Mobilidade de quadril 90/90", notes: MOB });
  });

  it("trocar o exercício troca a obs padrão junto; obs escrita à mão fica", async () => {
    __setExerciseNotes("c1", { supino_reto: "Escápulas encaixadas", remada_curvada: "Puxar com o cotovelo" });
    const t = renderTab([
      exRow({ name: "Supino reto", gifKey: "supino_reto", notes: "Escápulas encaixadas" }),
      exRow({ __id: "x2", name: "Supino reto", gifKey: "supino_reto", notes: "Cuidado com o ombro esquerdo" }),
    ]);
    const [first, second] = screen.getAllByPlaceholderText("Ex: Supino reto");
    await pick(first, "Rem", "Remada curvada");
    expect(t.all()[0]).toMatchObject({ name: "Remada curvada", notes: "Puxar com o cotovelo" });
    await pick(first, "Cru", "Crucifixo");
    expect(t.all()[0]).toMatchObject({ name: "Crucifixo", notes: "" });
    await pick(second, "Rem", "Remada curvada");
    expect(t.all()[1]).toMatchObject({ name: "Remada curvada", notes: "Cuidado com o ombro esquerdo" });
  });

  it("o áudio padrão também acompanha o exercício na troca; áudio gravado à mão fica", async () => {
    const A1 = "11111111-1111-4111-8111-111111111111/supino.webm";
    const A2 = "11111111-1111-4111-8111-111111111111/remada.webm";
    __setExerciseNotes("c1", { supino_reto: { audioPath: A1 }, remada_curvada: { audioPath: A2 } });
    const t = renderTab([
      exRow({ name: "Supino reto", gifKey: "supino_reto", audioPath: A1 }),
      exRow({ __id: "x2", name: "Supino reto", gifKey: "supino_reto", audioPath: "11111111-1111-4111-8111-111111111111/meu.webm" }),
    ]);
    const [first, second] = screen.getAllByPlaceholderText("Ex: Supino reto");
    await pick(first, "Rem", "Remada curvada");
    expect(t.all()[0]).toMatchObject({ name: "Remada curvada", audioPath: A2 });
    await pick(first, "Cru", "Crucifixo");
    expect(t.all()[0].audioPath).toBeUndefined();
    await pick(second, "Rem", "Remada curvada");
    expect(t.all()[1].audioPath).toBe("11111111-1111-4111-8111-111111111111/meu.webm");
  });

  it("ao puxar o exercício pela biblioteca, a observação e o áudio salvos já vêm preenchidos", async () => {
    __setExerciseNotes("c1", { mob_quadril: { notes: MOB, audioPath: "11111111-1111-4111-8111-111111111111/mob.webm" } });
    const t = renderTab([]);
    const card = screen.getByTestId("workout-card-A");
    await userEvent.click(within(card).getByRole("button", { name: /Buscar exercício/ }));
    await userEvent.click(screen.getByText("escolher-da-biblioteca"));
    expect(t.all().at(-1)).toMatchObject({ name: "Mobilidade de quadril", gifKey: "mob_quadril", notes: MOB, audioPath: "11111111-1111-4111-8111-111111111111/mob.webm" });
  });
});

describe("erro ao salvar", () => {
  it("explica o motivo em vez de uma mensagem genérica", async () => {
    const { describeSaveError } = await import("@/hooks/useExerciseNotes");
    expect(describeSaveError({ code: "PGRST205", message: "Could not find the table 'public.coach_exercise_notes' in the schema cache" })).toMatch(/ainda não existe no banco/);
    expect(describeSaveError({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/Sem permissão/);
    expect(describeSaveError({ message: "timeout" })).toBe("Não foi possível salvar a observação padrão: timeout");
  });
});

describe("Obs do exercício — ampliar só ao clicar", () => {
  it("fica numa linha; o botão amplia e recolhe", async () => {
    const { ExerciseNoteInput: Obs } = await import("../protocol-builder/ExerciseNoteInput");
    const longo = "Desça controlando em 3 segundos, joelhos alinhados com a ponta dos pés";
    const { rerender } = render(<Obs coachId={null} exercise={{ name: "Agachamento" }} value="Curta" onChange={() => {}} />);
    expect(screen.queryByTestId("exercise-note-expand")).toBeNull();
    expect(screen.getByLabelText("Observação").tagName).toBe("INPUT");
    rerender(<Obs coachId={null} exercise={{ name: "Agachamento" }} value={longo} onChange={() => {}} />);
    expect(screen.getByLabelText("Observação").tagName).toBe("INPUT");
    await userEvent.click(screen.getByTestId("exercise-note-expand"));
    expect(screen.getByLabelText("Observação").tagName).toBe("TEXTAREA");
    await userEvent.click(screen.getByTestId("exercise-note-expand"));
    expect(screen.getByLabelText("Observação").tagName).toBe("INPUT");
  });
});
