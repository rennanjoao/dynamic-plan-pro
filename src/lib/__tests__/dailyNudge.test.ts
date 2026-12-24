import { describe, it, expect } from "vitest";
import { dailyNudge, NUDGES, RETURN_AFTER_DAYS, type NudgeInput } from "../../../supabase/functions/_shared/dailyNudge";

const base: NudgeInput = {
  treino: { letra: "B", foco: "Posterior" },
  treinouHoje: false,
  ultimoTreino: "2026-12-23",
  hoje: "2026-12-24",
  semente: "abc",
};
const all = (kind: keyof typeof NUDGES, treino = "treino B (Posterior)") =>
  NUDGES[kind].map((p) => p.replace("{treino}", treino).replace("{Treino}", "T" + treino.slice(1)));

describe("dailyNudge", () => {
  it("dia de treino cita o treino e o foco", () => {
    expect(all("treino")).toContain(dailyNudge(base));
  });
  it("sem foco cita só a letra", () => {
    const msg = dailyNudge({ ...base, treino: { letra: "A", foco: null } });
    expect(all("treino", "treino A")).toContain(msg);
  });
  it("quem já treinou não recebe instrução de treinar", () => {
    expect(all("feito")).toContain(dailyNudge({ ...base, treinouHoje: true }));
  });
  it("dia de descanso", () => {
    expect(all("descanso")).toContain(dailyNudge({ ...base, treino: null }));
  });
  it("depois de vários dias parado o tom é de retorno", () => {
    const ultimoTreino = `2026-12-${24 - RETURN_AFTER_DAYS}`;
    expect(all("retorno")).toContain(dailyNudge({ ...base, ultimoTreino }));
  });
  it("mesma pessoa e dia dão a mesma frase; dias seguidos variam", () => {
    expect(dailyNudge(base)).toBe(dailyNudge(base));
    expect(dailyNudge({ ...base, hoje: "2026-12-25" })).not.toBe(dailyNudge(base));
  });
  it("nenhuma frase fala de dor, saúde, peso ou corpo e todas cabem no cartão", () => {
    for (const p of Object.values(NUDGES).flat()) {
      expect(p).not.toMatch(/\b(dor|lesão|saúde|remédio|peso|corpo|aparência)\b/i);
      expect(p.length).toBeLessThanOrEqual(200);
    }
  });
});
