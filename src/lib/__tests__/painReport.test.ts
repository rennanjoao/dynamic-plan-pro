import { describe, expect, it } from "vitest";
import { painLine, parsePainLines, sessionNote } from "@/lib/painReport";

const report = { exercise: "Agachamento livre (barra)", region: "Joelho", level: "forte" as const };

describe("aviso de dor", () => {
  it("o que é escrito é lido de volta, sem misturar com o recado", () => {
    const text = `${painLine(report)}\nTreino puxado hoje.`;
    expect(parsePainLines(text)).toEqual({
      pain: [{ exercise: "Agachamento livre (barra)", region: "joelho", level: "forte" }],
      rest: "Treino puxado hoje.",
    });
  });

  it("a dor vem primeiro e não é cortada pelo limite do recado", () => {
    const note = sessionNote([report], "x".repeat(600))!;
    expect(note.length).toBe(500);
    expect(parsePainLines(note).pain).toHaveLength(1);
  });

  it("sem dor e sem recado não grava nada", () => {
    expect(sessionNote([], "   ")).toBeUndefined();
  });
});
