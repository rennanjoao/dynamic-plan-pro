import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { markTutorialSeen, matchTutorialRequest, TUTORIAL_VIDEOS, tutorialFromParam, wasTutorialSeen } from "@/lib/tutorialVideos";
import { normalizeSlides, sanitizeRoute } from "@/lib/whatsNew";

describe("matchTutorialRequest", () => {
  it("pedido de vídeo de uma seção → só aquele vídeo", () => {
    expect(matchTutorialRequest("quero ver o vídeo da dieta")).toEqual(["dieta"]);
    expect(matchTutorialRequest("Vídeo do treino, por favor")).toEqual(["treino"]);
    expect(matchTutorialRequest("tem tutorial do FODMAP?")).toEqual(["ferramentas"]);
    expect(matchTutorialRequest("vídeo do check-in")).toEqual(["outros"]);
  });
  it("pedido genérico → vídeo completo e todas as partes", () => {
    expect(matchTutorialRequest("Quero ver os vídeos de como usar o app.")).toEqual(
      ["completo", "abertura", "dieta", "ferramentas", "treino", "novidadeTreino", "outros"],
    );
    expect(matchTutorialRequest("não sei usar o aplicativo")).toContain("completo");
  });
  it("vídeo da cadência, do RIR ou das novidades do treino → só o vídeo de novidades", () => {
    expect(matchTutorialRequest("tem vídeo da cadência?")).toEqual(["novidadeTreino"]);
    expect(matchTutorialRequest("quero ver o vídeo do RIR")).toEqual(["novidadeTreino"]);
    expect(matchTutorialRequest("vídeo das novidades do treino")).toEqual(["novidadeTreino"]);
    expect(matchTutorialRequest("vídeo da novidade no seu treino")).toEqual(["novidadeTreino"]);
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

describe("vídeo de novidades do treino (RIR e cadência)", () => {
  it("o arquivo do vídeo existe no app", () => {
    const rel = TUTORIAL_VIDEOS.novidadeTreino.src.replace(/^\//, "");
    expect(existsSync(resolve(process.cwd(), "public", rel))).toBe(true);
  });
  it("tutorialFromParam só aceita chaves de vídeo que existem", () => {
    expect(tutorialFromParam("novidadeTreino")).toBe("novidadeTreino");
    expect(tutorialFromParam("dieta")).toBe("dieta");
    expect(tutorialFromParam("nao-existe")).toBeNull();
    expect(tutorialFromParam("__proto__")).toBeNull();
    expect(tutorialFromParam("")).toBeNull();
    expect(tutorialFromParam(null)).toBeNull();
  });
  it("o recado do SQL 0019 vira 3 slides válidos e o botão do vídeo usa uma rota/chave aceitas", () => {
    const sql = readFileSync(resolve(process.cwd(), "drizzle/migrations/0019_novidade_treino_rir_cadencia.sql"), "utf8");
    const json = /\$json\$([\s\S]*?)\$json\$/.exec(sql)?.[1];
    expect(json).toBeTruthy();
    const raw = JSON.parse(json as string);
    const slides = normalizeSlides(raw);
    expect(slides).toHaveLength(3);
    expect(raw).toHaveLength(3);
    const cta = slides[0].cta;
    expect(cta?.label).toBe("Assistir ao vídeo");
    expect(sanitizeRoute(cta?.route)).toBe("/student-area?tutorial=novidadeTreino");
    const key = new URLSearchParams((cta?.route ?? "").split("?")[1]).get("tutorial");
    expect(tutorialFromParam(key)).toBe("novidadeTreino");
    expect(slides[2].cta?.route).toBe("/workout-plan");
  });
});
