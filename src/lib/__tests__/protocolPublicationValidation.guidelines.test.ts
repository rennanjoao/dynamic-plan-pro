import { describe, expect, it } from "vitest";
import { validateProtocolForPublication } from "@/lib/protocolPublicationValidation";
import { blankProtocolPayload } from "@/lib/protocolCopy";
import type { ProtocolPayload } from "@/lib/protocolSchema";

type P = ProtocolPayload & { showGuidelines?: boolean };

describe("Diretriz de treino não depende mais de chave de visibilidade", () => {
  it("não avisa sobre diretriz oculta nem com a chave antiga desligada", () => {
    const p = { ...blankProtocolPayload(), showGuidelines: false } as P;
    p.guidelines = { ...p.guidelines, training: "Falha só na última série." };
    expect(validateProtocolForPublication(p).warnings.join(" ")).not.toMatch(/oculta/);
  });

  it("não avisa quando a diretriz está vazia", () => {
    const vazio = { ...blankProtocolPayload(), showGuidelines: false } as P;
    expect(validateProtocolForPublication(vazio).warnings.join(" ")).not.toMatch(/oculta/);
  });
});
