import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ total: 1005, failFirst: false, calls: 0 }));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: {} }));
vi.mock("@/integrations/supabase/client", () => {
  const q = () => {
    let from = 0, to = 0;
    const chain = {
      select: () => chain, not: () => chain, order: () => chain,
      range: (a: number, b: number) => { from = a; to = b; return chain; },
      then: (res: (v: unknown) => void) => {
        h.calls += 1;
        if (h.failFirst) { h.failFirst = false; return res({ data: null, error: { message: "rede" } }); }
        const rows = [];
        for (let i = from; i <= Math.min(to, h.total - 1); i++) rows.push({ exercise_key: `ex_${String(i).padStart(5, "0")}`, file_name: `ex_${i}.gif`, display_name: null, aliases: null, primary_muscle_group: null, secondary_muscle_groups: null });
        return res({ data: rows, error: null });
      },
    };
    return chain;
  };
  return { supabase: { from: q, storage: { from: () => ({ getPublicUrl: (f: string) => ({ data: { publicUrl: `https://x/${f}` } }) }) } } };
});

import { invalidateExerciseLibraryCache, loadLibrary, getExerciseGifUrl } from "@/lib/exerciseLibrary";

describe("biblioteca de GIFs — mais de 1000 exercícios", () => {
  beforeEach(() => { invalidateExerciseLibraryCache(); h.calls = 0; h.failFirst = false; });

  it("carrega todas as páginas (antes parava em 1000)", async () => {
    const lib = await loadLibrary();
    expect(lib.size).toBe(1005);
    expect(await getExerciseGifUrl("x", "ex_01004")).toBe("https://x/ex_1004.gif");
    expect(h.calls).toBe(2);
  });

  it("falha de rede não fica guardada: a próxima chamada tenta de novo", async () => {
    h.failFirst = true;
    expect((await loadLibrary()).size).toBe(0);
    expect((await loadLibrary()).size).toBe(1005);
  });
});
