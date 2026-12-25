import { describe, expect, it } from "vitest";
import { buildFoodAlerts } from "@/lib/foodAlerts";

describe("atenção de alergia na dieta", () => {
  it("lactose marca leite e derivados, não o que é vegetal ou sem lactose", () => {
    const a = buildFoodAlerts("Intolerância à lactose");
    expect(a("Iogurte natural")).toBe("lactose/leite");
    expect(a("Queijo minas frescal")).toBe("lactose/leite");
    expect(a("Whey protein concentrado")).toBe("lactose/leite");
    expect(a("Leite de coco")).toBeNull();
    expect(a("Leite desnatado sem lactose")).toBeNull();
    expect(a("Arroz branco cozido")).toBeNull();
  });

  it("alergia à proteína do leite marca também o 'sem lactose'", () => {
    expect(buildFoodAlerts("APLV")("Leite sem lactose")).toBe("lactose/leite");
    expect(buildFoodAlerts("alergia a leite")("Iogurte zero lactose")).toBe("lactose/leite");
  });

  it("glúten, ovo e camarão", () => {
    const a = buildFoodAlerts("Celíaca, alergia a ovo e camarão");
    expect(a("Pão francês")).toBe("glúten");
    expect(a("Ovo de galinha cozido")).toBe("ovo");
    expect(a("Camarão cozido")).toBe("frutos do mar");
    expect(a("Pão de queijo")).toBeNull();
    expect(a("Frango grelhado")).toBeNull();
  });

  it("alimento citado pelo nome, sem pegar o parecido", () => {
    const a = buildFoodAlerts("Intolerante a lactose, não gosto de batata doce. Abacaxi");
    expect(a("Batata doce cozida")).toBe("batata doce");
    expect(a("Abacaxi cru")).toBe("abacaxi");
    expect(a("Batata inglesa cozida")).toBeNull();
    expect(a("Doce de abóbora")).toBeNull();
  });

  it("quem nega não gera aviso", () => {
    for (const texto of ["Não tenho alergia", "Nenhuma", "Não", "", null, "Sem intolerâncias"]) {
      const a = buildFoodAlerts(texto);
      expect(a("Leite integral")).toBeNull();
      expect(a("Pão francês")).toBeNull();
    }
    expect(buildFoodAlerts("Não tenho intolerância a lactose")("Leite integral")).toBeNull();
    expect(buildFoodAlerts("Não tenho alergia, mas não gosto de peixe")("Tilápia grelhada")).toBe("peixe");
  });
});
