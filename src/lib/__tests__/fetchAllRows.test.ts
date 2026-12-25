import { describe, expect, it } from "vitest";
import { fetchAllRows } from "@/lib/fetchAllRows";

/** Servidor que devolve no máximo `cap` linhas por consulta, como o Supabase. */
const server = (total: number, cap: number) => {
  const rows = Array.from({ length: total }, (_, i) => i);
  const calls: Array<[number, number]> = [];
  return {
    calls,
    page: async (from: number, to: number) => {
      calls.push([from, to]);
      return { data: rows.slice(from, Math.min(to + 1, from + cap)), error: null };
    },
  };
};

describe("fetchAllRows", () => {
  it("passa do limite de 1000 linhas por consulta", async () => {
    const s = server(2345, 1000);
    await expect(fetchAllRows(s.page)).resolves.toHaveLength(2345);
  });

  it("não para antes da hora se o servidor entregar páginas menores", async () => {
    const s = server(900, 400);
    const rows = await fetchAllRows(s.page);
    expect(rows).toHaveLength(900);
    expect(new Set(rows).size).toBe(900);
  });

  it("respeita o teto de segurança", async () => {
    const s = server(5000, 1000);
    await expect(fetchAllRows(s.page, { maxRows: 3000 })).resolves.toHaveLength(3000);
  });

  it("erro não vira lista incompleta", async () => {
    await expect(fetchAllRows(async () => ({ data: null, error: new Error("caiu") }))).rejects.toThrow("caiu");
  });
});
