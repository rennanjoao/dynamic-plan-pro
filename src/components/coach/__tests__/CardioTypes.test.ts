import { describe, expect, it } from "vitest";
import { CARDIO_TYPES } from "../protocol-builder/WorkoutsTabParts";

describe("tipos de aeróbico", () => {
  it("tem escada e elíptico, com Outro por último", () => {
    expect(CARDIO_TYPES).toContain("Escada");
    expect(CARDIO_TYPES).toContain("Elíptico");
    expect(CARDIO_TYPES.at(-1)).toBe("Outro");
  });
});
