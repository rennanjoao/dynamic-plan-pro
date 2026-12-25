import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ current: { user: { id: "a" } } as unknown }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: session.current }, error: null }) } },
}));

import { clearOfflineProtocol, offlineUserId, withOfflineFallback } from "@/lib/offlineCache";

const fail = async () => { throw new Error("Failed to fetch"); };

beforeEach(() => { localStorage.clear(); session.current = { user: { id: "a" } }; });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("cópia do protocolo no aparelho", () => {
  it("com internet guarda; sem internet devolve a cópia com a data", async () => {
    await withOfflineFallback("treino", "a", true, async () => ({ dia: "A" }));
    const offline = await withOfflineFallback("treino", "a", true, fail);
    expect(offline.data).toEqual({ dia: "A" });
    expect(offline.offlineSince).toBeTruthy();
  });

  it("sem cópia, a falha continua sendo falha (nunca vira 'não publicado')", async () => {
    await expect(withOfflineFallback("treino", "a", true, fail)).rejects.toThrow();
  });

  it("modo espelho e prévia não guardam nem leem", async () => {
    await withOfflineFallback("treino", "a", false, async () => ({ dia: "A" }));
    await expect(withOfflineFallback("treino", "a", true, fail)).rejects.toThrow();
  });

  it("servidor confirmou que não há protocolo: a cópia é apagada", async () => {
    await withOfflineFallback("treino", "a", true, async () => ({ dia: "A" }));
    await withOfflineFallback("treino", "a", true, async () => null);
    await expect(withOfflineFallback("treino", "a", true, fail)).rejects.toThrow();
  });

  it("resposta vazia sem login válido não apaga a cópia", async () => {
    await withOfflineFallback<unknown>("treino", "a", true, async () => ({ dia: "A" }));
    session.current = null;
    const result = await withOfflineFallback<unknown>("treino", "a", true, async () => null);
    expect(result.data).toEqual({ dia: "A" });
  });

  it("sinal fraco: depois de 6 s mostra a cópia", async () => {
    await withOfflineFallback("treino", "a", true, async () => ({ dia: "A" }));
    vi.useFakeTimers();
    const pending = withOfflineFallback("treino", "a", true, () => new Promise<{ dia: string }>(() => {}));
    await vi.advanceTimersByTimeAsync(6_000);
    await expect(pending).resolves.toMatchObject({ data: { dia: "A" } });
  });

  it("modo avião: nem tenta buscar", async () => {
    await withOfflineFallback("treino", "a", true, async () => ({ dia: "A" }));
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const fetcher = vi.fn(async () => ({ dia: "B" }));
    await expect(withOfflineFallback("treino", "a", true, fetcher)).resolves.toMatchObject({ data: { dia: "A" } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sair da conta apaga tudo; só falha de rede no login usa o dono da cópia", async () => {
    await withOfflineFallback("treino", "a", true, async () => ({ dia: "A" }));
    expect(offlineUserId({ name: "AuthRetryableFetchError" })).toBe("a");
    expect(offlineUserId({ name: "AuthApiError" })).toBeNull();
    expect(offlineUserId(null)).toBeNull();
    localStorage.setItem("outra_coisa", "fica");
    clearOfflineProtocol();
    expect(offlineUserId({ name: "AuthRetryableFetchError" })).toBeNull();
    expect(localStorage.length).toBe(1);
  });
});
