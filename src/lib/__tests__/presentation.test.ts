import { describe, expect, it } from "vitest";
import {
  arrowHead, firstName, fitContain, photoKey, pickSources, presetPanels, sourceKey, undoLast,
  type PresentationSource, type ShapeMap,
} from "@/lib/presentation";

const src = (kind: "checkin" | "anamnesis", id: string, date: string, photos: Record<string, string> = { frente: "f.jpg" }): PresentationSource =>
  ({ kind, id, date, photos });

const SOURCES = [
  src("checkin", "c3", "2026-12-23"),
  src("checkin", "c2", "2026-12-08", {}),
  src("checkin", "c1", "2026-11-23"),
  src("anamnesis", "a", "2026-10-05"),
];

describe("modo apresentação", () => {
  it("o anterior é o envio com foto logo antes do atual; dá para escolher outro", () => {
    expect(pickSources(SOURCES)).toEqual({ current: "checkin:c3", previous: "checkin:c1" });
    expect(pickSources(SOURCES, "checkin:c1")).toEqual({ current: "checkin:c1", previous: "anamnesis:a" });
    expect(pickSources(SOURCES, "checkin:c3", "anamnesis:a").previous).toBe("anamnesis:a");
    // envio sem foto ou igual ao atual não serve de comparação
    expect(pickSources(SOURCES, "checkin:c2", "checkin:c2")).toEqual({ current: "checkin:c3", previous: "checkin:c1" });
    expect(pickSources([SOURCES[3]])).toEqual({ current: "anamnesis:a", previous: "" });
    expect(sourceKey(SOURCES[0])).toBe("checkin:c3");
  });

  it("monta os atalhos: 4 atuais, 4 anteriores e antes × depois", () => {
    const atuais = presetPanels("atuais", "checkin:c3", "checkin:c1", "frente");
    expect(atuais.map((p) => p.pose)).toEqual(["frente", "costas", "lateral_dir", "lateral_esq"]);
    expect(atuais.every((p) => p.source === "checkin:c3")).toBe(true);
    expect(presetPanels("anteriores", "checkin:c3", "checkin:c1", "frente").every((p) => p.source === "checkin:c1")).toBe(true);
    expect(presetPanels("comparar", "checkin:c3", "checkin:c1", "costas").map(photoKey)).toEqual(["checkin:c1/costas", "checkin:c3/costas"]);
  });

  it("a foto cabe inteira na área, sem cortar", () => {
    expect(fitContain(400, 400, 900, 1200)).toEqual({ w: 300, h: 400 });
    expect(fitContain(150, 900, 900, 1200)).toEqual({ w: 150, h: 200 });
    expect(fitContain(0, 400, 900, 1200)).toBeNull();
  });

  it("desfaz o desenho mais recente só entre as fotos da tela", () => {
    const shape = (id: number) => ({ id, tool: "line" as const, color: "#fff", points: [] });
    const map: ShapeMap = { a: [shape(1), shape(4)], b: [shape(2)], escondida: [shape(9)] };
    const after = undoLast(map, ["a", "b"]);
    expect(after.a.map((s) => s.id)).toEqual([1]);
    expect(after.b).toHaveLength(1);
    expect(after.escondida).toHaveLength(1);
    expect(undoLast(map, ["vazia"])).toBe(map);
  });

  it("mostra só o primeiro nome e a seta aponta para o fim", () => {
    expect(firstName("  Marina Exemplo Silva ")).toBe("Marina");
    expect(firstName(null)).toBe("");
    const [one, two] = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 10);
    expect(one.x).toBeLessThan(100);
    expect(two.x).toBeLessThan(100);
    expect(one.y).toBeCloseTo(-two.y);
  });
});
