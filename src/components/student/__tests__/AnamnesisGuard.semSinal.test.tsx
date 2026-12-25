/**
 * Sem sinal e com o login vencido, a renovação fica ~25 s tentando. Com o
 * protocolo guardado no aparelho, a tela não pode esperar por isso.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const h = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: h.getSession } } }));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: {} }));

import { AnamnesisGuard } from "../AnamnesisGuard";
import { deviceUser } from "@/lib/offlineCache";

const open = () =>
  render(
    <MemoryRouter initialEntries={["/workout-plan"]}>
      <AnamnesisGuard><div>meu treino</div></AnamnesisGuard>
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("offline_protocol_owner", "a");
  h.getSession.mockReset();
  h.getSession.mockReturnValue(new Promise(() => {})); // login que nunca responde
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("abrir o app sem sinal", () => {
  it("modo avião: abre na hora, sem perguntar ao login", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    open();
    expect(await screen.findByText("meu treino")).toBeTruthy();
    expect(h.getSession).not.toHaveBeenCalled();
    await expect(deviceUser()).resolves.toEqual({ id: "a", stalled: true });
  });

  it("sinal fraco: espera no máximo 3 s", async () => {
    vi.useFakeTimers();
    open();
    expect(screen.queryByText("meu treino")).toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(screen.getByText("meu treino")).toBeTruthy();
  });

  it("quem já estava bloqueado continua bloqueado", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    localStorage.setItem("coach_access_status_a", "1");
    open();
    expect(await screen.findByText("Plataforma temporariamente indisponível")).toBeTruthy();
    expect(screen.queryByText("meu treino")).toBeNull();
  });
});
