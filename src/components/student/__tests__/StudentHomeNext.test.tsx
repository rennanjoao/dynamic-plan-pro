import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/feedbackCountdown", async (original) => ({
  ...(await original<typeof import("@/lib/feedbackCountdown")>()),
  fetchFeedbackCountdown: vi.fn(async () => ({ lastCheckin: null, firstOpened: null })),
}));

import StudentHomeNext from "../home/StudentHomeNext";

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

const base: Parameters<typeof StudentHomeNext>[0] = {
  userId: "s1", previewQS: "previewAs=s1", name: "Marina Teste", nameLoading: false, streak: 0,
  trainedToday: false, doneDates: [], logsLoading: false,
  payload: { workouts: [{ key: "A", focus: "Glúteos", exercises: [1, 2, 3] }], weekDays: {} },
  protocolLoading: false, hasProtocol: true, today: { tipo: "treino", letra: "A", foco: "Glúteos" },
  todayRegistered: false, confirmDisabled: true, onConfirm: vi.fn(), nudge: null, guidelinesNew: true,
  onOpenGuidelines: vi.fn(), unreadFeedback: false, anamnesisEditsLeft: 0, isPartner: false,
  alerts: null, planCard: null, footer: null, onProfile: vi.fn(),
};

const show = (props: Partial<typeof base> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <StudentHomeNext {...base} {...props} />
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );

afterEach(cleanup);

describe("StudentHomeNext", () => {
  it("começa o treino de hoje mantendo o modo espelho no link", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /Começar treino/ }));
    expect(screen.getByTestId("where").textContent).toBe("/workout-plan?start=A&previewAs=s1");
  });

  it("não deixa confirmar treino quando o botão está bloqueado", () => {
    const onConfirm = vi.fn();
    show({ onConfirm });
    fireEvent.click(screen.getByRole("button", { name: "Já treinei hoje" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("em descanso, leva para a dieta", () => {
    show({ today: { tipo: "descanso" } });
    expect(screen.queryByRole("button", { name: /Começar treino/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver dieta" }));
    expect(screen.getByTestId("where").textContent).toBe("/routine?previewAs=s1");
  });

  it("sem protocolo, avisa que o plano está sendo montado", () => {
    show({ hasProtocol: false, payload: null, today: null });
    expect(screen.getByRole("heading", { name: "Seu plano está sendo montado" })).toBeTruthy();
  });

  it("mantém o aviso das diretrizes e abre a tela delas", () => {
    const onOpenGuidelines = vi.fn();
    show({ onOpenGuidelines });
    fireEvent.click(screen.getByRole("button", { name: /leia as diretrizes/ }));
    expect(onOpenGuidelines).toHaveBeenCalledOnce();
  });
});
