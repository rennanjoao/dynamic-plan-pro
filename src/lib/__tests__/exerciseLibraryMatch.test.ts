import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/integrations/supabase/untyped", () => ({ sb: {} }));
import { buildNameIndex, looseExerciseKey, resolveLibraryEntry, type LibraryEntry } from "@/lib/exerciseLibrary";

const e = (key: string, displayName: string, aliases: string[] = []): LibraryEntry => ({
  key, displayName, aliases, url: `https://gif/${key}.gif`, primaryMuscleGroup: null, secondaryMuscleGroups: [],
});
const entries = [
  e("supino_reto_halteres", "Supino reto com halteres"),
  e("supino_inclinado_halteres", "Supino inclinado com halteres"),
  e("crucifixo_maquina", "Crucifixo na máquina (peck deck)", ["Peck deck", "Voador"]),
  e("cadeira_extensora", "Cadeira extensora"),
  e("rosca_alternada", "Rosca alternada com halter"),
];
const lib = new Map(entries.map((x) => [x.key, x]));
const idx = buildNameIndex(entries);
const find = (name: string, key?: string) => resolveLibraryEntry(lib, idx, name, key)?.key ?? null;

describe("GIF do exercício — achar pelo nome", () => {
  it("gifKey válido manda", () => {
    expect(find("Qualquer nome", "cadeira_extensora")).toBe("cadeira_extensora");
  });
  it("gifKey que não existe mais cai no nome", () => {
    expect(find("Cadeira extensora", "chave_apagada")).toBe("cadeira_extensora");
  });
  it("nome de exibição, apelido e variações de escrita", () => {
    expect(find("Supino reto com halteres")).toBe("supino_reto_halteres");
    expect(find("Supino Reto c/ Halter")).toBe("supino_reto_halteres");
    expect(find("supino reto - halteres")).toBe("supino_reto_halteres");
    expect(find("Peck deck")).toBe("crucifixo_maquina");
    expect(find("Crucifixo na máquina")).toBe("crucifixo_maquina");
    expect(find("Rosca alternada com halteres")).toBe("rosca_alternada");
  });
  it("não troca por exercício parecido", () => {
    expect(find("Supino declinado com halteres")).toBeNull();
    expect(find("Cadeira flexora")).toBeNull();
    expect(find("")).toBeNull();
  });
  it("forma solta ignora preposições, plural e parênteses", () => {
    expect(looseExerciseKey("Crucifixo na máquina (peck deck)")).toBe(looseExerciseKey("crucifixo maquina"));
    expect(looseExerciseKey("Supino reto com halteres")).toBe(looseExerciseKey("halter supino reto"));
  });
});
