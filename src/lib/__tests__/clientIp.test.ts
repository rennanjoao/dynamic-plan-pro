import { describe, it, expect } from "vitest";
import { clientIp } from "../../../supabase/functions/_shared/clientIp";

const req = (h: Record<string, string>) => new Request("https://x.test/", { headers: h });

describe("clientIp (limite de tentativas por IP)", () => {
  it("usa o cabeçalho da borda quando existe, ignorando x-forwarded-for forjado", () => {
    expect(clientIp(req({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "1.2.3.4, 5.6.7.8" }))).toBe("203.0.113.9");
  });
  it("sem o cabeçalho da borda, mantém o comportamento anterior (primeiro x-forwarded-for)", () => {
    expect(clientIp(req({ "x-forwarded-for": "198.51.100.7, 10.0.0.1" }))).toBe("198.51.100.7");
  });
  it("sem nenhum cabeçalho, devolve 'unknown'", () => {
    expect(clientIp(req({}))).toBe("unknown");
  });
  it("cabeçalho vazio cai para o fallback", () => {
    expect(clientIp(req({ "cf-connecting-ip": "  ", "x-forwarded-for": "198.51.100.7" }))).toBe("198.51.100.7");
  });
});
