import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const calls: Array<[string, ...unknown[]]> = [];
let result: { data: unknown; error: unknown } = { data: null, error: null };

vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {};
  const rec = (name: string) => (...args: unknown[]) => {
    calls.push([name, ...args]);
    return chain;
  };
  for (const m of ["select", "eq", "not", "order", "limit"]) chain[m] = rec(m);
  chain.maybeSingle = () => Promise.resolve(result);
  return { supabase: { from: (t: string) => { calls.push(["from", t]); return chain; } } };
});

import { useFirstProtocolOpenedAt } from "@/hooks/useFirstProtocolOpenedAt";

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("useFirstProtocolOpenedAt", () => {
  beforeEach(() => {
    calls.length = 0;
    result = { data: null, error: null };
  });

  it("nunca abriu o protocolo → null (aluno novo)", async () => {
    const { result: r } = renderHook(() => useFirstProtocolOpenedAt("u1"), { wrapper: wrapper() });
    await waitFor(() => expect(r.current.data).toBeNull());
    expect(r.current.isSuccess).toBe(true);
  });

  it("devolve a data da 1ª abertura (a mais antiga, só protocolos do aluno, sem modelos)", async () => {
    result = { data: { student_first_viewed_at: "2026-10-01T12:00:00Z" }, error: null };
    const { result: r } = renderHook(() => useFirstProtocolOpenedAt("u1"), { wrapper: wrapper() });
    await waitFor(() => expect(r.current.data).toBe("2026-10-01T12:00:00Z"));
    expect(calls).toContainEqual(["from", "protocols"]);
    expect(calls).toContainEqual(["eq", "student_id", "u1"]);
    expect(calls).toContainEqual(["eq", "is_template", false]);
    expect(calls).toContainEqual(["not", "student_first_viewed_at", "is", null]);
    expect(calls).toContainEqual(["order", "student_first_viewed_at", { ascending: true }]);
  });

  it("erro na consulta → fica sem resposta (undefined), então o vídeo não abre", async () => {
    result = { data: null, error: new Error("boom") };
    const { result: r } = renderHook(() => useFirstProtocolOpenedAt("u1"), { wrapper: wrapper() });
    await waitFor(() => expect(r.current.isError).toBe(true));
    expect(r.current.data).toBeUndefined();
  });

  it("sem usuário → não consulta", () => {
    renderHook(() => useFirstProtocolOpenedAt(null), { wrapper: wrapper() });
    expect(calls).toHaveLength(0);
  });
});
