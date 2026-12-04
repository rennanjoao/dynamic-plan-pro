import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ upserts: [] as unknown[], deletes: [] as unknown[] }));
vi.mock("@/integrations/supabase/untyped", () => ({
  sb: {
    from: () => ({
      select: () => ({ eq: async () => ({ data: [], error: null }) }),
      upsert: async (row: unknown) => { h.upserts.push(row); return { error: null }; },
      delete: () => ({ eq: () => ({ in: async (_c: string, keys: string[]) => { h.deletes.push(keys); return { error: null }; } }) }),
    }),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// Diálogo da biblioteca: um botão que "escolhe" a Mobilidade de quadril.
vi.mock("@/components/coach/CoachExerciseLibraryDialog", async () => {
  const React = await import("react");
  return {
    CoachExerciseLibraryDialog: (p: { open: boolean; onConfirm: (i: unknown[]) => void }) =>
      p.open ? React.createElement("button", { type: "button", onClick: () => p.onConfirm([{ key: "mob_quadril", displayName: "Mobilidade de quadril", url: "u" }]) }, "escolher-da-biblioteca") : null,
  };
});

import { ExerciseNoteInput } from "../protocol-builder/ExerciseNoteInput";
import { __setExerciseNotes, findSavedNote } from "@/hooks/useExerciseNotes";
import { WorkoutsTab } from "../protocol-builder/WorkoutsTab";
import { ConfirmProvider } from "@/components/ConfirmProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

describe("Observação padrão do exercício", () => {
  beforeEach(() => { h.upserts = []; h.deletes = []; __setExerciseNotes("c1", {}); });

  it("salva a observação do exercício como padrão e depois permite remover", async () => {
    function Harness() {
      const [v, setV] = useState("Respirar fundo, 3x de cada lado");
      return <ExerciseNoteInput coachId="c1" exercise={{ name: "Mobilidade de quadril", gifKey: "mob_quadril" }} value={v} onChange={setV} />;
    }
    render(<Harness />);
    const btn = screen.getByTestId("exercise-note-default");
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(btn);
    expect(h.upserts[0]).toMatchObject({ coach_id: "c1", exercise_key: "mob_quadril", notes: "Respirar fundo, 3x de cada lado" });
    expect(screen.getByTestId("exercise-note-default").getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByTestId("exercise-note-default"));
    expect(h.deletes[0]).toEqual(["mob_quadril", "mobilidade_de_quadril"]);
  });

  it("acha pela chave do GIF ou pelo nome", () => {
    const m = new Map([["mobilidade_de_quadril", "obs pelo nome"]]);
    expect(findSavedNote(m, { name: "Mobilidade de quadril", gifKey: "outra" })).toBe("obs pelo nome");
    expect(findSavedNote(m, { name: "Outra coisa" })).toBeNull();
  });

  it("ao puxar o exercício da biblioteca para um aluno, a observação salva já vem preenchida", async () => {
    __setExerciseNotes("c1", { mob_quadril: "Respirar fundo, 3x de cada lado" });
    const setPayload = vi.fn();
    const payload = ProtocolPayloadSchema.parse({
      setup: { split: "A", mealsCount: 4, carbCycle: false },
      workouts: [{ key: "A", focus: "Inferiores", exercises: [] }],
      weekDays: { seg: "A" },
    });
    render(
      <QueryClientProvider client={new QueryClient()}><TooltipProvider><ConfirmProvider>
        <WorkoutsTab payload={payload} setPayload={setPayload} coachId="c1" />
      </ConfirmProvider></TooltipProvider></QueryClientProvider>,
    );
    const card = screen.getByTestId("workout-card-A");
    await userEvent.click(within(card).getByRole("button", { name: /Buscar exercício/ }));
    await userEvent.click(screen.getByText("escolher-da-biblioteca"));
    const added = setPayload.mock.calls.at(-1)![0].workouts[0].exercises.at(-1);
    expect(added).toMatchObject({ name: "Mobilidade de quadril", gifKey: "mob_quadril", notes: "Respirar fundo, 3x de cada lado" });
  });
});
