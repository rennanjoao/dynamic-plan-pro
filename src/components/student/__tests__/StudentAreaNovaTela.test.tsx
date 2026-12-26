/**
 * A tela inicial nova está em conferência: só o admin vê, e só no modo espelho.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";

const state = vi.hoisted(() => ({ isAdmin: true }));

vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    const api: unknown = new Proxy({}, {
      get: (_t, prop) => prop === "then"
        ? (ok: (v: unknown) => unknown, err: (e: unknown) => unknown) => Promise.resolve({ data: null, error: null }).then(ok, err)
        : () => api,
    });
    return api;
  };
  const session = { user: { id: "coach-1" } };
  return {
    supabase: {
      from: builder,
      rpc: (name: string) => name === "has_role" ? Promise.resolve({ data: state.isAdmin, error: null }) : builder(),
      auth: {
        getSession: async () => ({ data: { session }, error: null }),
        getUser: async () => ({ data: { user: session.user }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      },
      functions: { invoke: async () => ({ data: null, error: null }) },
      channel: () => { const c: Record<string, unknown> = {}; c.on = () => c; c.subscribe = () => c; return c; },
      removeChannel: () => {},
    },
  };
});

import StudentArea from "@/pages/StudentArea";

const show = (url: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[url]}><StudentArea /></MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );

afterEach(() => { cleanup(); state.isAdmin = true; });

describe("tela inicial nova", () => {
  it("aparece para o admin no modo espelho, com a opção de comparar", async () => {
    const { container } = show("/student-area?previewAs=s1");
    expect(await screen.findByRole("button", { name: "Ver tela atual" })).toBeTruthy();
    expect(container.querySelector(".eph")).not.toBeNull();
  });

  it("não aparece para a própria aluna", async () => {
    const { container } = show("/student-area");
    await waitFor(() => expect(screen.getByText("Lista de Compras")).toBeTruthy());
    expect(container.querySelector(".eph")).toBeNull();
    expect(screen.queryByRole("button", { name: /Ver tela/ })).toBeNull();
  });

  it("não aparece no espelho de um treinador que não é admin", async () => {
    state.isAdmin = false;
    const { container } = show("/student-area?previewAs=s1");
    await waitFor(() => expect(screen.getByText("Lista de Compras")).toBeTruthy());
    expect(container.querySelector(".eph")).toBeNull();
    expect(screen.queryByRole("button", { name: /Ver tela/ })).toBeNull();
  });
});
