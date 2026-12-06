import { beforeEach, describe, expect, it } from "vitest";
import { previewPayload, readCoachPreview, stashCoachPreview } from "@/lib/coachPreview";

describe("prévia do coach (Ver como aluno)", () => {
  beforeEach(() => localStorage.clear());

  it("guarda o protocolo da tela e a área do aluno lê só no modo prévia", () => {
    stashCoachPreview("s1", { workouts: [{ key: "A" }] }, "Protocolo novo");
    expect(previewPayload(true, "s1")).toEqual({ workouts: [{ key: "A" }] });
    expect(previewPayload(false, "s1")).toBeNull();
    expect(previewPayload(true, "s2")).toBeNull();
  });

  it("expira depois de 6 h", () => {
    stashCoachPreview("s1", { workouts: [] , x: 1 });
    expect(readCoachPreview("s1", Date.now() + 7 * 3600 * 1000)).toBeNull();
    expect(localStorage.getItem("coach_preview_payload_s1")).toBeNull();
  });
});
