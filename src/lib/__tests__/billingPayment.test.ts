import { describe, expect, it } from "vitest";
import { cardLinkMessage, cardLinkWhatsappUrl } from "@/lib/billingPayment";

describe("pedido de link de pagamento no cartão", () => {
  it("leva valor e vencimento na mensagem", () => {
    const message = cardLinkMessage(150, "2026-12-28");
    expect(message).toContain("link de pagamento");
    expect(message).toContain("R$ 150,00");
    expect(message).toContain("28/12/2026");
  });

  it("monta o link com o 55 quando o número vem sem DDI", () => {
    const url = cardLinkWhatsappUrl("(11) 90000-0000", 150, "2026-12-28");
    expect(url?.startsWith("https://wa.me/5511900000000?text=")).toBe(true);
    expect(decodeURIComponent(url!.split("?text=")[1])).toBe(cardLinkMessage(150, "2026-12-28"));
  });

  it("sem número cadastrado não gera link", () => {
    expect(cardLinkWhatsappUrl(null, 150, "2026-12-28")).toBeNull();
    expect(cardLinkWhatsappUrl("", 150, "2026-12-28")).toBeNull();
  });
});
