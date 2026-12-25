import { describe, expect, it } from "vitest";
import { changedElsewhere, readDraftVersion } from "@/lib/draftConflict";

const client = (revision: number | null, stamp: string | null, error: unknown = null) => ({
  from: (table: string) => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({
          data: table === "protocols"
            ? (revision == null ? null : { revision })
            : (stamp == null ? null : { updated_at: stamp }),
          error,
        }),
      }),
    }),
  }),
});

describe("rascunho em dois aparelhos", () => {
  const known = { revision: 3, draftStamp: "2026-12-25T10:00:00+00:00" };

  it("não acusa quando o servidor está como este aparelho deixou", () => {
    expect(changedElsewhere(known, { ...known })).toBe(false);
  });

  it("acusa rascunho regravado em outro lugar", () => {
    expect(changedElsewhere(known, { revision: 3, draftStamp: "2026-12-25T10:05:00+00:00" })).toBe(true);
  });

  it("acusa rascunho criado em outro lugar quando aqui não havia nenhum", () => {
    expect(changedElsewhere({ revision: 3, draftStamp: null }, known)).toBe(true);
  });

  it("acusa publicação feita em outro lugar", () => {
    expect(changedElsewhere(known, { revision: 4, draftStamp: null })).toBe(true);
  });

  it("rascunho descartado em outro lugar não trava o autosave", () => {
    expect(changedElsewhere(known, { revision: 3, draftStamp: null })).toBe(false);
  });

  it("lê a versão e o horário do rascunho", async () => {
    await expect(readDraftVersion(client(3, "x"), "p1")).resolves.toEqual({ revision: 3, draftStamp: "x" });
    await expect(readDraftVersion(client(3, null), "p1")).resolves.toEqual({ revision: 3, draftStamp: null });
  });

  it("erro de leitura não é tratado como 'ninguém mexeu'", async () => {
    await expect(readDraftVersion(client(3, "x", new Error("sem rede")), "p1")).rejects.toThrow("sem rede");
  });
});
