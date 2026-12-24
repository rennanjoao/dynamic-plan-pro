import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StudentRow } from "../StudentRow";
import type { StudentStatus } from "@/hooks/useCoachStudents";
import { TooltipProvider } from "@/components/ui/tooltip";

const student = {
  id: "s1", name: "Maria Silva", alertLevel: "ok", daysInactive: 0, daysSinceLastFeedback: 3,
  currentWeight: 62, lastFeedback: "2026-11-10", goal: "Hipertrofia", awaitingReply: null,
} as unknown as StudentStatus;

const handlers = () => ({ onOpenProfile: vi.fn(), onProtocol: vi.fn(), onUnlink: vi.fn(), onLatestFeedback: vi.fn() });

describe("linha do aluno no painel do coach", () => {
  it("ações têm rótulo, menu leva às abas da ficha e Desvincular fica separado", async () => {
    const h = handlers();
    render(<TooltipProvider><StudentRow student={student} {...h} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: /^protocolo$/i }));
    expect(h.onProtocol).toHaveBeenCalled();
    expect(h.onUnlink).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /mais ações para maria silva/i }));
    for (const label of ["Abrir ficha do aluno", "Check-ins", "Evolução", "Postura", "Treinos", "Anamnese", "Desvincular aluno"]) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
    await userEvent.click(screen.getByText("Postura"));
    expect(h.onOpenProfile).toHaveBeenCalledWith(student, "postura");
  });

  it("tocar no nome abre a ficha do aluno", async () => {
    const h = handlers();
    render(<TooltipProvider><StudentRow student={student} {...h} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: /abrir ficha de maria silva/i }));
    expect(h.onOpenProfile).toHaveBeenCalledWith(student);
  });

  it("check-in sem resposta: botão Responder passa na frente e abre o painel", async () => {
    const h = handlers();
    const since = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const pending = { ...student, awaitingReply: { count: 2, since } } as StudentStatus;
    render(<TooltipProvider><StudentRow student={pending} {...h} /></TooltipProvider>);
    expect(screen.getByText(/2 check-ins esperando resposta · há 2 dias/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^protocolo$/i })).toBeNull();
    await userEvent.click(screen.getByTestId("row-reply-button"));
    expect(h.onLatestFeedback).toHaveBeenCalledWith(pending);
  });

  it("alerta adiado: mostra a data e o aluno segue 'Em dia'", () => {
    const snoozed = { ...student, daysSinceLastFeedback: 19, snoozedUntil: "2026-12-28" } as StudentStatus;
    render(<TooltipProvider><StudentRow student={snoozed} {...handlers()} /></TooltipProvider>);
    expect(screen.getByText(/há 19 dias · alerta adiado até 28\/12/)).toBeTruthy();
  });

  it("pausar: menu mostra Pausar; pausado mostra selo, data e Retomar", async () => {
    const onTogglePause = vi.fn();
    const { unmount } = render(<TooltipProvider><StudentRow student={student} {...handlers()} onTogglePause={onTogglePause} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: /mais ações para maria silva/i }));
    await userEvent.click(await screen.findByText("Pausar aluno"));
    expect(onTogglePause).toHaveBeenCalledWith(student);
    unmount();

    const paused = { ...student, pausedAt: "2026-12-01T12:00:00Z", pausedReason: "Viajando" } as StudentStatus;
    render(<TooltipProvider><StudentRow student={paused} {...handlers()} onTogglePause={onTogglePause} /></TooltipProvider>);
    expect(screen.getByTestId("paused-badge")).toBeTruthy();
    expect(screen.getByText(/Pausado desde 01\/12 · Viajando/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /mais ações para maria silva/i }));
    expect(await screen.findByText("Retomar aluno")).toBeTruthy();
  });

  it("aluno atrasado: menu oferece adiar o alerta; em dia, não", async () => {
    const onSnooze = vi.fn();
    const late = { ...student, alertLevel: "critical", daysSinceLastFeedback: 19 } as StudentStatus;
    const first = render(<TooltipProvider><StudentRow student={late} {...handlers()} onSnooze={onSnooze} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: /mais ações para maria silva/i }));
    await userEvent.click(await screen.findByText("Adiar alerta de atraso"));
    expect(onSnooze).toHaveBeenCalledWith(late);
    first.unmount();

    render(<TooltipProvider><StudentRow student={student} {...handlers()} onSnooze={onSnooze} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: /mais ações para maria silva/i }));
    expect(await screen.findByText("Abrir ficha do aluno")).toBeTruthy();
    expect(screen.queryByText("Adiar alerta de atraso")).toBeNull();
  });
});
