import { describe, expect, it } from "vitest";
import { anchorFor, manualMarker, measurePhoto, mergeMarkers, suggestMarkers, type Landmark, type PhotoBody } from "../postureMarkers";

/** Corpo de pé e alinhado, de frente, numa foto 1000×1000. */
function body(overrides: Record<number, [number, number]> = {}): PhotoBody {
  const base: Record<number, [number, number]> = {
    0: [0.5, 0.1], 7: [0.54, 0.1], 8: [0.46, 0.1],
    11: [0.62, 0.25], 12: [0.38, 0.25], 23: [0.57, 0.52], 24: [0.43, 0.52],
    25: [0.57, 0.72], 26: [0.43, 0.72], 27: [0.57, 0.92], 28: [0.43, 0.92],
  };
  const landmarks: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  for (const [i, [x, y]] of Object.entries({ ...base, ...overrides })) landmarks[Number(i)] = { x, y, visibility: 1 };
  return { landmarks, width: 1000, height: 1000 };
}
const keys = (list: Array<{ key: string }>) => list.map((m) => m.key);
const photos = { frente: "f", costas: "c", lateral_dir: "d", lateral_esq: "e" };

describe("measurePhoto", () => {
  it("corpo alinhado não gera sugestão", () => {
    expect(measurePhoto("frente", body())).toEqual([]);
    expect(measurePhoto("costas", body())).toEqual([]);
  });

  it("diz o lado do aluno, que troca entre frente e costas", () => {
    const tilted = body({ 11: [0.62, 0.23], 12: [0.38, 0.27] }); // ombro da direita da imagem mais alto
    expect(measurePhoto("frente", tilted)[0].text).toContain("ombro esquerdo");
    expect(measurePhoto("costas", tilted)[0].text).toContain("ombro direito");
  });

  it("aponta o joelho para dentro da linha, só de frente", () => {
    const valgus = body({ 25: [0.52, 0.72] }); // joelho da direita da imagem entra
    const front = measurePhoto("frente", valgus);
    expect(keys(front)).toEqual(["joelhos_para_dentro"]);
    expect(front[0].text).toContain("joelho esquerdo");
    expect(measurePhoto("costas", valgus)).toEqual([]);
  });

  it("cabeça à frente só na foto de lado, para qualquer direção", () => {
    const side = (nose: number, ear: number) => body({ 0: [nose, 0.1], 7: [ear, 0.1], 8: [ear, 0.1], 11: [0.5, 0.25], 12: [0.5, 0.25], 23: [0.5, 0.52], 24: [0.5, 0.52] });
    expect(keys(measurePhoto("lateral_dir", side(0.62, 0.56)))).toEqual(["cabeca_anteriorizada"]);
    expect(keys(measurePhoto("lateral_esq", side(0.38, 0.44)))).toEqual(["cabeca_anteriorizada"]);
    expect(measurePhoto("lateral_dir", side(0.57, 0.51))).toEqual([]);
  });
});

describe("suggestMarkers e mergeMarkers", () => {
  const tilted = body({ 11: [0.62, 0.23], 12: [0.38, 0.27] });
  const ai = { items: { lombar_acentuada: { grade: "mild", description: "curva acentuada" }, pes_desabados: { grade: "none", description: "" } } } as never;

  it("junta a leitura da IA com a medida, sempre por aceitar", () => {
    const list = suggestMarkers("checkin:1", photos, { frente: tilted }, ai);
    expect(keys(list)).toEqual(["lombar_acentuada", "ombros_desnivelados"]);
    expect(list.map((m) => m.origin)).toEqual(["ia", "medida"]);
    expect(list.every((m) => !m.accepted && m.photo.startsWith("checkin:1/"))).toBe(true);
    expect(list[0].text).toBe("IA: curva acentuada");
  });

  it("não desfaz o que o treinador fez", () => {
    const first = suggestMarkers("checkin:1", photos, { frente: tilted }, ai);
    const [lower, shoulder] = first;
    const current = [{ ...lower, accepted: true, at: { x: 0.1, y: 0.1 } }, { ...shoulder, at: { x: 0.2, y: 0.2 } }];
    const merged = mergeMarkers(current, first, new Set(), new Set([shoulder.id]));
    expect(merged.map((m) => m.at)).toEqual([{ x: 0.1, y: 0.1 }, { x: 0.2, y: 0.2 }]);
    expect(mergeMarkers([], first, new Set([lower.id]), new Set()).map((m) => m.id)).toEqual([shoulder.id]);
  });

  it("ponto manual entra aceito, mesmo sem corpo achado", () => {
    const manual = manualMarker("pes_desabados", "checkin:1", photos, {}, "x");
    expect(manual).toMatchObject({ accepted: true, origin: "manual", at: anchorFor("pes_desabados", null) });
    expect(manualMarker("nao_existe", "checkin:1", photos, {}, "y")).toBeNull();
  });
});
