import { describe, expect, it } from "vitest";
import { chargesPollInterval } from "../studentPlans";

describe("chargesPollInterval", () => {
  it("consulta a cada 10 s enquanto há cobrança pendente com valor", () => {
    expect(chargesPollInterval([{ status: "pending", amount: 150 }])).toBe(10_000);
    expect(chargesPollInterval([{ status: "paid", amount: 150 }, { status: "pending", amount: "89.9" }])).toBe(10_000);
  });

  it("para de consultar sem pendência, antes de carregar ou com valor zero", () => {
    expect(chargesPollInterval(undefined)).toBe(false);
    expect(chargesPollInterval([])).toBe(false);
    expect(chargesPollInterval([{ status: "paid", amount: 150 }])).toBe(false);
    expect(chargesPollInterval([{ status: "pending", amount: 0 }])).toBe(false);
    expect(chargesPollInterval([{ status: "pending", amount: null }])).toBe(false);
  });
});
