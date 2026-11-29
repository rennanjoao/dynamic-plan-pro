import { beforeEach, describe, expect, it } from "vitest";
import { markTutorialSeen, matchTutorialRequest, wasTutorialSeen } from "@/lib/tutorialVideos";

describe("matchTutorialRequest", () => {
  it("pedido de vídeo de uma seção → só aquele vídeo", () => {
    expect(matchTutorialRequest("quero ver o vídeo da dieta")).toEqual(["dieta"]);
    expect(matchTutorialRequest("Vídeo do treino, por favor")).toEqual(["treino"]);
    expect(matchTutorialRequest("tem tutorial do FODMAP?")).toEqual(["ferramentas"]);
    expect(matchTutorialRequest("vídeo do check-in")).toEqual(["outros"]);
  });
  it("pedido genérico → vídeo completo e todas as partes", () => {
    expect(matchTutorialRequest("Quero ver os vídeos de como usar o app.")).toEqual(
      ["completo", "abertura", "dieta", "ferramentas", "treino", "outros"],
    );
    expect(matchTutorialRequest("não sei usar o aplicativo")).toContain("completo");
  });
  it("pergunta comum não vira vídeo", () => {
    expect(matchTutorialRequest("quanto de proteína eu como no almoço?")).toBeNull();
    expect(matchTutorialRequest("posso trocar arroz por batata?")).toBeNull();
  });
});

describe("vídeo de boas-vindas visto", () => {
  beforeEach(() => localStorage.clear());
  it("marca por aluna", () => {
    expect(wasTutorialSeen("a")).toBe(false);
    markTutorialSeen("a");
    expect(wasTutorialSeen("a")).toBe(true);
    expect(wasTutorialSeen("b")).toBe(false);
  });
});
