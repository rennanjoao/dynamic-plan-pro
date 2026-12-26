/**
 * O painel novo do Coach está em conferência: só o admin vê o botão que o liga,
 * e o painel atual segue sendo o padrão.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { StudentStatus } from "@/hooks/useCoachStudents";

const state = vi.hoisted(() => ({ isAdmin: true }));

const student = (id: string, name: string, extra: Partial<StudentStatus> = {}): StudentStatus => ({
  id, name, email: "", lastFeedback: "2026-12-01T12:00:00Z", lastAnamnesis: null, alertLevel: "ok",
  daysInactive: 3, daysSinceLastFeedback: 3, lastWorkout: null, lastMeal: null, goal: "Hipertrofia",
  currentWeight: null, targetWeight: null, feedbackIntervalDays: 14, warningDays: 14, criticalDays: 16,
  weightTrend: { deltaKg: null, direction: null, isStagnant: false }, clinicalSignal: null, insightSituacao: null,
  awaitingFirstProtocol: false, awaitingReply: null, ...extra,
});

const rows = [
  student("a", "Aluna Esperando", { awaitingReply: { since: "2026-12-20T12:00:00Z", count: 1 } }),
  student("b", "Aluna Atrasada", { alertLevel: "critical", daysSinceLastFeedback: 20 }),
  student("c", "Aluna Pausada", { alertLevel: "critical", pausedAt: "2026-12-01T12:00:00Z" }),
];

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
    },
  };
});
vi.mock("@/hooks/useCoachStudents", () => ({
  useCoachStudentsPaged: () => ({
    students: rows, awaitingQueue: [rows[0]], filteredAll: rows, manualOrderedAll: rows, filteredCount: rows.length,
    stats: { total: 3, critical: 1, warning: 0, ok: 1, awaitingReply: 1, paused: 1 }, isLoading: false,
  }),
  useCoachStudentsLite: () => ({ data: rows }),
}));
vi.mock("@/hooks/usePlatformBilling", () => ({ usePlatformBilling: () => ({ data: [] }), worstPlatformStatus: () => null }));
vi.mock("@/hooks/useCoachIdentity", () => ({ useOwnCoachIdentity: () => ({ cref: null }), coachSignature: () => "" }));
vi.mock("@/components/coach/CoachNotificationBell", () => ({ default: () => null }));
vi.mock("@/components/coach/dashboard/PriorityQueuePanel", () => ({ PriorityQueuePanel: ({ title }: { title?: string }) => <p>{title ?? "fila antiga"}</p> }));
vi.mock("@/components/coach/dashboard/OrganizeStudentsDialog", () => ({ OrganizeStudentsDialog: () => null }));
vi.mock("@/components/coach/dashboard/InviteDialog", () => ({ InviteDialog: ({ open }: { open: boolean }) => open ? <p>convite aberto</p> : null }));
vi.mock("@/components/coach/dashboard/ProfileDialog", () => ({ ProfileDialog: () => null }));
vi.mock("@/components/coach/dashboard/StudentProfileSheet", () => ({ StudentProfileSheet: () => null }));
vi.mock("@/components/coach/dashboard/StudentFeedbackConfigDialog", () => ({
  StudentFeedbackConfigDialog: ({ student: s }: { student: StudentStatus | null }) => s ? <p>adiar {s.name}</p> : null,
}));
vi.mock("@/components/coach/busy-week/BusyWeekManager", () => ({ BusyWeekManager: () => null }));
vi.mock("@/components/coach/ExerciseDefaultsDialog", () => ({ ExerciseDefaultsDialog: () => null }));
vi.mock("@/components/coach/ProtocolBuilder", () => ({ default: () => <p>protocolo aberto</p> }));

import CoachDashboard from "@/pages/CoachDashboard";

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TooltipProvider>
        <MemoryRouter><CoachDashboard /></MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );

const queue = () => screen.getByRole("region", { name: "Fila de hoje" });

beforeEach(() => { localStorage.clear(); window.scrollTo = () => {}; });
afterEach(() => { cleanup(); state.isAdmin = true; });

describe("painel novo do Coach", () => {
  it("quem não é admin fica no painel atual, mesmo com a escolha salva", async () => {
    state.isAdmin = false;
    localStorage.setItem("coach_panel_next", "1");
    show();
    expect(await screen.findByTestId("awaiting-reply-banner")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId("toggle-next-panel")).toBeNull());
    expect(screen.queryByText("Fila de hoje")).toBeNull();
  });

  it("o admin começa no painel atual, liga o novo e volta", async () => {
    show();
    const toggle = await screen.findByTestId("toggle-next-panel");
    expect(screen.getByTestId("awaiting-reply-banner")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(queue()).toBeInTheDocument();
    expect(screen.queryByTestId("awaiting-reply-banner")).toBeNull();
    expect(localStorage.getItem("coach_panel_next")).toBe("1");
    fireEvent.click(screen.getByTestId("toggle-next-panel"));
    expect(screen.queryByText("Fila de hoje")).toBeNull();
    expect(localStorage.getItem("coach_panel_next")).toBe("0");
  });

  it("a fila mostra quem espera e quem está atrasado, sem os pausados", async () => {
    localStorage.setItem("coach_panel_next", "1");
    show();
    await screen.findByText("Fila de hoje");
    expect(within(queue()).getByText("Aluna Esperando")).toBeInTheDocument();
    expect(within(queue()).getByText("Aluna Atrasada")).toBeInTheDocument();
    expect(within(queue()).queryByText("Aluna Pausada")).toBeNull();
    fireEvent.click(within(queue()).getByRole("button", { name: "Adiar" }));
    expect(screen.getByText("adiar Aluna Atrasada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Convidar aluno/ }));
    expect(screen.getByText("convite aberto")).toBeInTheDocument();
  });

  it("Responder abre o protocolo da aluna", async () => {
    localStorage.setItem("coach_panel_next", "1");
    show();
    await screen.findByText("Fila de hoje");
    fireEvent.click(within(queue()).getByRole("button", { name: "Responder" }));
    expect(await screen.findByText("protocolo aberto")).toBeInTheDocument();
  });
});
