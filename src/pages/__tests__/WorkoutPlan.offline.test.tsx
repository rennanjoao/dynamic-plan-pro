/**
 * Sinal fraco: a tela nunca diz "não publicado" quando o que falhou foi a conexão;
 * com cópia no aparelho, abre o treino e avisa.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import WorkoutPlan from "../WorkoutPlan";

const h = vi.hoisted(() => ({
  protocol: null as null | Record<string, unknown>,
  offline: false,
  hookCalls: [] as unknown[][],
}));

vi.mock("@/hooks/useAuthUserId", () => ({ useAuthUserId: () => "u1" }));
vi.mock("@/hooks/useWakeLock", () => ({ useWakeLock: () => {} }));
vi.mock("@/hooks/useHighlightTarget", () => ({ useHighlightTarget: () => {} }));
vi.mock("@/hooks/useWorkoutSession", () => ({ isSessionStale: () => false }));
vi.mock("@/hooks/useCurrentPeriodizationWeek", () => ({
  useCurrentPeriodizationWeek: (...args: unknown[]) => {
    h.hookCalls.push(args);
    return 2;
  },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      let cols: string[] | null = null;
      const chain: Record<string, unknown> = {};
      for (const m of ["eq", "order", "limit", "not", "in"]) chain[m] = () => chain;
      // Devolve só as colunas que a consulta PEDIU — esquecer de selecionar a data tem de quebrar o teste.
      chain.select = (c: string) => { cols = c.split(",").map((x) => x.trim()); return chain; };
      chain.maybeSingle = async () => {
        if (h.offline && table === "protocols") return { data: null, error: { message: "Failed to fetch" } };
        if (table !== "protocols" || !h.protocol) return { data: null, error: null };
        const row = h.protocol;
        return { data: cols ? Object.fromEntries(cols.filter((c) => c in row).map((c) => [c, row[c]])) : row, error: null };
      };
      return chain;
    },
    auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } }, error: null }) },
    channel: () => { const ch: Record<string, unknown> = {}; ch.on = () => ch; ch.subscribe = () => ch; return ch; },
    removeChannel: () => {},
  },
}));

// Filhos substituídos por marcadores simples (só importa o que a tela entrega a eles).
vi.mock("@/components/shared/ExerciseNameButton", () => ({ ExerciseNameButton: () => null }));
vi.mock("@/components/student/ProtocolQuestionButton", () => ({ default: () => null }));
vi.mock("@/components/student/WorkoutMode", () => ({ default: () => null }));
vi.mock("@/components/student/WorkoutHistory", () => ({ default: () => null }));
vi.mock("@/components/student/MobilityExerciseRow", () => ({ MobilityExerciseRow: () => null }));
vi.mock("@/components/student/MobilitySuggestedDrawer", () => ({ MobilitySuggestedDrawer: () => null }));
vi.mock("@/components/student/WorkoutGuideDrawer", () => ({ WorkoutGuideDrawer: () => null }));
vi.mock("@/components/student/PreviewModeBar", () => ({ default: () => null }));
vi.mock("@/components/student/PreviousProtocolButton", () => ({ default: () => null }));
vi.mock("@/components/student/LoadProgressionDrawer", () => ({ LoadProgressionDrawer: () => null }));
vi.mock("@/components/ui/PageLoader", async () => {
  const React = await import("react");
  return { PageLoader: () => React.createElement("div", { "data-testid": "loader" }) };
});
vi.mock("@/components/student/WorkoutPeriodizationView", async () => {
  const React = await import("react");
  return { default: (p: { initialWeek: number }) => React.createElement("div", { "data-testid": "period-view", "data-week": String(p.initialWeek) }) };
});
vi.mock("@/components/student/WorkoutStrategyHeader", async () => {
  const React = await import("react");
  return { default: (p: { currentWeek: number }) => React.createElement("div", { "data-testid": "strategy-header", "data-week": String(p.currentWeek) }) };
});

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><WorkoutPlan /></MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  localStorage.clear();
  h.offline = false;
  h.protocol = {
    id: "p1",
    coach_id: "c1",
    payload: { workouts: [{ key: "A", focus: "Peito", exercises: [{ name: "Supino", sets: "3", reps: "10", rest: "60s" }] }] },
  };
});

describe("treino sem conexão", () => {
  it("sem cópia: avisa que não carregou e deixa tentar de novo", async () => {
    h.offline = true;
    show();
    expect(await screen.findByTestId("load-failed")).toBeTruthy();
    expect(screen.queryByText("Treinos ainda não publicados.")).toBeNull();
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
  });

  it("depois de abrir uma vez, abre sem internet com o aviso", async () => {
    show();
    await screen.findByText(/Peito/);
    expect(screen.queryByTestId("offline-banner")).toBeNull();
    cleanup();
    h.offline = true;
    show();
    expect(await screen.findByTestId("offline-banner")).toBeTruthy();
    expect(screen.getByText(/Peito/)).toBeTruthy();
  });
});
