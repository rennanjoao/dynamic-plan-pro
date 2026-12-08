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

describe("biblioteca de GIFs — cópia no aparelho", () => {
  beforeEach(() => { invalidateExerciseLibraryCache(); h.calls = 0; h.failFirst = false; });

  it("a 2ª abertura usa a cópia salva e não consulta o banco", async () => {
    await loadLibrary();
    expect(h.calls).toBe(2);
    // simula fechar e abrir o app: some só a memória, a cópia do aparelho fica
    const saved = localStorage.getItem("exlib:v1");
    expect(saved).toBeTruthy();
    invalidateExerciseLibraryCache();
    localStorage.setItem("exlib:v1", saved!);
    h.calls = 0;
    const lib = await loadLibrary();
    expect(lib.size).toBe(1005);
    expect(h.calls).toBe(0);
  });

  it("cópia com mais de 30 min abre na hora e atualiza em segundo plano", async () => {
    await loadLibrary();
    const old = JSON.parse(localStorage.getItem("exlib:v1")!);
    old.at = Date.now() - 31 * 60 * 1000;
    invalidateExerciseLibraryCache();
    localStorage.setItem("exlib:v1", JSON.stringify(old));
    h.calls = 0;
    const lib = await loadLibrary();
    expect(lib.size).toBe(1005);
    await vi.waitFor(() => expect(h.calls).toBe(2));
  });

  it("limpar o cache (GIF novo) apaga também a cópia do aparelho", async () => {
    await loadLibrary();
    invalidateExerciseLibraryCache();
    expect(localStorage.getItem("exlib:v1")).toBeNull();
  });

  it("cópia estragada é ignorada", async () => {
    localStorage.setItem("exlib:v1", "{nao-e-json");
    expect((await loadLibrary()).size).toBe(1005);
  });
});
