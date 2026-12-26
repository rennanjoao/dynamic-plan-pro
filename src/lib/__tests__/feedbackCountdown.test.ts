import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { checkinStatus } from "../feedbackCountdown";

const dias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const dados = (ultimo: number | null, abriu: number | null = 60) => ({
  lastCheckin: ultimo == null ? null : dias(ultimo),
  firstOpened: abriu == null ? null : dias(abriu),
});

describe("checkinStatus", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-26T15:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); });

  it("não conta nada antes de a aluna abrir o protocolo", () => {
    expect(checkinStatus(dados(3, null))).toBeNull();
    expect(checkinStatus(undefined)).toBeNull();
  });

  it("segue o prazo que o coach definiu", () => {
    expect(checkinStatus(dados(8))?.label).toBe("Em 6 dias");
    expect(checkinStatus(dados(8), 7)?.label).toBe("Atrasado");
    expect(checkinStatus(dados(13))?.label).toBe("Amanhã");
    expect(checkinStatus(dados(14))?.label).toBe("É hoje");
    expect(checkinStatus(dados(20))).toMatchObject({ label: "Atrasado", late: true });
  });

  it("sem check-in, conta desde a primeira abertura", () => {
    expect(checkinStatus(dados(null, 4))?.label).toBe("Em 10 dias");
  });

  it("não acusa atraso quando o coach adiou", () => {
    expect(checkinStatus(dados(20), 14, "2026-12-30")).toMatchObject({ label: "Adiado", late: false });
  });
});
