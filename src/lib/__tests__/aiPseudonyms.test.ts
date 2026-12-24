import { describe, it, expect } from "vitest";
import { buildNameAliases, hideNames, maskDeep, prepareAssistantPayload, showNames } from "@/lib/aiPseudonyms";

const names = ["Maria Aparecida Souza", "Joana Lima", "Clara Nunes"];
const aliases = buildNameAliases(names);

describe("hideNames / showNames", () => {
  it("troca nome completo, primeiro+último e primeiro nome, ignorando acento e maiúscula", () => {
    for (const form of ["Maria Aparecida Souza", "maria souza", "MARIA", "Márià"]) {
      expect(hideNames(`como está ${form}?`, aliases)).toBe("como está [ALUNO1]?");
    }
  });
  it("não mexe em pedaço de outra palavra", () => {
    expect(hideNames("Mariana foi à marinha", aliases)).toBe("Mariana foi à marinha");
  });
  it("nome que também é palavra comum só conta com maiúscula", () => {
    expect(hideNames("coma clara de ovo", aliases)).toBe("coma clara de ovo");
    expect(hideNames("e a Clara?", aliases)).toBe("e a [ALUNO3]?");
  });
  it("pega nomes repetidos em sequência", () => {
    expect(hideNames("Joana, Joana Joana", aliases)).toBe("[ALUNO2], [ALUNO2] [ALUNO2]");
  });
  it("volta o código para o nome, com ou sem colchetes", () => {
    expect(showNames("[ALUNO1] e ALUNO2 pendentes", aliases)).toBe("Maria Aparecida Souza e Joana Lima pendentes");
    expect(showNames("[ALUNO9]", aliases)).toBe("o aluno");
  });
  it("dois com o mesmo primeiro nome: não atribui à pessoa errada", () => {
    const two = buildNameAliases(["Maria Souza", "Maria Alves"]);
    expect(hideNames("Maria Alves e Maria", two)).toBe("[ALUNO2] e [NOME1]");
    expect(showNames("[NOME1]", two)).toBe("Maria");
  });
});

describe("maskDeep", () => {
  it("campo que é só o nome vira código, mesmo em minúsculas e palavra comum", () => {
    const one = buildNameAliases(["clara"]);
    expect(maskDeep({ name: "clara", food: "clara de ovo" }, one)).toEqual({ name: "[ALUNO1]", food: "clara de ovo" });
  });
});

describe("prepareAssistantPayload", () => {
  const coachCtx = {
    name: "Rennan",
    isCoach: true,
    privateNames: ["Paula Dias"],
    coachContext: {
      students: [{ name: "Joana Lima", goal: "hipertrofia" }],
      recentCheckins: [{ studentName: "Joana Lima" }],
      openAlerts: [{ studentName: "Paula Dias", message: "Paula está há 20 dias sem check-in" }],
    },
  };

  it("coach: nenhum nome sai, nem o dele nem a lista completa", () => {
    const out = prepareAssistantPayload(coachCtx, [{ role: "user", content: "e a paula? e a Joana Lima?" }]);
    const sent = JSON.stringify([out.athleteContext, out.messages]);
    expect(sent).not.toMatch(/paula|joana|rennan|lima/i);
    expect(out.athleteContext).not.toHaveProperty("privateNames");
    expect(out.athleteContext).not.toHaveProperty("name");
    const paula = out.messages[0].content.match(/\[ALUNO\d\]/)![0];
    expect(showNames(paula, out.aliases)).toBe("Paula Dias");
  });

  it("aluno: o próprio nome é escondido no feedback e volta como primeiro nome", () => {
    const out = prepareAssistantPayload(
      { name: "Joana Lima", isCoach: false, recentCheckIns: [{ coach_feedback: "Oi Joana, mandou bem!" }] },
      [{ role: "assistant", content: "Oi Joana Lima" }],
    );
    expect(JSON.stringify([out.athleteContext, out.messages])).not.toMatch(/joana|lima/i);
    expect(showNames("Oi [ALUNO1]!", out.aliases)).toBe("Oi Joana!");
  });

  it("sem contexto (ainda carregando) manda as mensagens como estão", () => {
    const out = prepareAssistantPayload(undefined, [{ role: "user", content: "oi" }]);
    expect(out.athleteContext).toBeUndefined();
    expect(out.messages[0].content).toBe("oi");
  });
});
