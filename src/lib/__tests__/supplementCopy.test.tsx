import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { loadStudentsWithSupplements, mergeSupplements } from "@/lib/supplementCopy";

vi.mock("@/integrations/supabase/untyped", () => ({ sb: {} }));

const s = (name: string, extra: Record<string, unknown> = {}) => ({ name, dose: "1 dose", timing: "Manhã", notes: "", ...extra }) as never;

describe("copiar suplementos de outro aluno", () => {
  const src = {
    supplements: [s("Creatina"), s("Whey"), s("Magnésio"), s("Ômega 3")],
    combos: [{ name: "Manhã", timing: "Manhã", supplementIndexes: [0, 2] }, { name: "Noite", timing: "Noite", supplementIndexes: [1, 3] }],
  };

  it("soma aos atuais e refaz os índices dos combos", () => {
    const base = { supplements: [s("Vitamina D")], supplementCombos: [] };
    const out = mergeSupplements(base, src, new Set([0, 2, 3]), "add");
    expect(out.supplements.map((x: { name: string }) => x.name)).toEqual(["Vitamina D", "Creatina", "Magnésio", "Ômega 3"]);
    // combo Manhã (Creatina+Magnésio) vem junto; o Noite perdeu o Whey e ficou com 1 item: não vem
    expect(out.supplementCombos).toEqual([{ name: "Manhã", timing: "Manhã", supplementIndexes: [1, 2] }]);
  });

  it("substituir troca tudo; a origem não é alterada", () => {
    const base = { supplements: [s("Vitamina D")], supplementCombos: [{ name: "X", timing: "", supplementIndexes: [0] }] };
    const out = mergeSupplements(base, src, new Set([1, 3]), "replace");
    expect(out.supplements.map((x: { name: string }) => x.name)).toEqual(["Whey", "Ômega 3"]);
    expect(out.supplementCombos).toEqual([{ name: "Noite", timing: "Noite", supplementIndexes: [0, 1] }]);
    expect(src.supplements).toHaveLength(4);
  });

  it("lista só alunos ativos com suplementos, usando o rascunho quando houver", async () => {
    const tables: Record<string, unknown[]> = {
      coach_students: [{ student_id: "me" }, { student_id: "s1" }, { student_id: "s2" }, { student_id: "s3" }],
      protocols: [
        { id: "p1", student_id: "s1", payload: { supplements: [s("Creatina")] } },
        { id: "p2", student_id: "s2", payload: { supplements: [] } },
        { id: "p3", student_id: "s3", payload: { supplements: [s("Antigo")] } },
      ],
      protocol_drafts: [{ protocol_id: "p3", payload: { supplements: [s("Novo do rascunho")] } }],
      profiles: [{ user_id: "s1", full_name: "Bia" }, { user_id: "s3", full_name: "Ana" }],
    };
    const client = { from: (t: string) => { const q: Record<string, unknown> = {}; const done = () => Promise.resolve({ data: tables[t] ?? [], error: null }); for (const m of ["select", "eq", "in", "order"]) q[m] = () => Object.assign(done(), q); return q; } };
    const list = await loadStudentsWithSupplements("c1", "me", client);
    expect(list.map((x) => [x.name, x.supplements[0].name, x.fromDraft])).toEqual([["Ana", "Novo do rascunho", true], ["Bia", "Creatina", false]]);
  });
});

