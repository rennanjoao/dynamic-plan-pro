/**
 * announcementFollowUp.test.ts — quando perguntar "facilitou ou dificultou?".
 * Regra: o aviso conta como a 1ª entrada; a pergunta vem na 2ª (voltar ao app depois de 30+ min),
 * no máximo 2 vezes, nunca depois de respondida e some em 30 dias.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  ENTRY_GAP_MS, FOLLOW_UP_TTL_MS, MAX_ASKS, dueFollowUp, emptyFollowUpState, enterApp, loadFollowUpState,
  markAsked, markDone, noteEntry, parseFollowUpState, recordAnswered, recordAsked, registerSeen,
  rememberSeenAnnouncements,
} from "../announcementFollowUp";

const T0 = Date.UTC(2026, 11, 8, 12, 0, 0);
const MIN = 60_000;
const ann = (id: string, ask = true) => ({ id, title: `Aviso ${id}`, ask_feedback: ask });

describe("registerSeen", () => {
  it("só guarda avisos que pedem a pergunta, começando na 1ª entrada", () => {
    const s = registerSeen(emptyFollowUpState(), [ann("a"), ann("b", false)], T0);
    expect(s.items).toEqual([{ id: "a", title: "Aviso a", seenAt: T0, entries: 1, asks: 0, askedAtEntry: 0, done: false }]);
  });
  it("não registra duas vezes o mesmo aviso (nem depois de respondido)", () => {
    const once = markDone(registerSeen(emptyFollowUpState(), [ann("a")], T0), "a");
    const again = registerSeen(once, [ann("a")], T0 + 5 * MIN);
    expect(again).toBe(once);
    expect(again.items[0].done).toBe(true);
  });
});

describe("noteEntry", () => {
  it("só é entrada nova depois de 30 min longe; antes disso só renova a atividade", () => {
    const base = registerSeen({ lastActiveAt: T0, items: [] }, [ann("a")], T0);
    const quick = noteEntry(base, T0 + 5 * MIN);
    expect(quick.isNewEntry).toBe(false);
    expect(quick.state.items[0].entries).toBe(1);
    expect(quick.state.lastActiveAt).toBe(T0 + 5 * MIN);

    const later = noteEntry(base, T0 + ENTRY_GAP_MS);
    expect(later.isNewEntry).toBe(true);
    expect(later.state.items[0].entries).toBe(2);
  });
  it("a primeira abertura do app é entrada, mas ainda sem aviso não conta nada", () => {
    const r = noteEntry(emptyFollowUpState(), T0);
    expect(r.isNewEntry).toBe(true);
    expect(r.state).toEqual({ lastActiveAt: T0, items: [] });
  });
  it("aviso já respondido não soma entradas", () => {
    const done = markDone(registerSeen({ lastActiveAt: T0, items: [] }, [ann("a")], T0), "a");
    expect(noteEntry(done, T0 + 2 * ENTRY_GAP_MS).state.items[0].entries).toBe(1);
  });
});

describe("dueFollowUp", () => {
  const afterSecondEntry = () =>
    noteEntry(registerSeen({ lastActiveAt: T0, items: [] }, [ann("a")], T0), T0 + 40 * MIN).state;

  it("na entrada do aviso ainda não; na 2ª entrada sim", () => {
    const first = registerSeen({ lastActiveAt: T0, items: [] }, [ann("a")], T0);
    expect(dueFollowUp(first, T0)).toBeNull();
    expect(dueFollowUp(afterSecondEntry(), T0 + 40 * MIN)?.id).toBe("a");
  });
  it("depois de perguntar, só volta numa entrada posterior, no máximo 2 vezes", () => {
    let s = markAsked(afterSecondEntry(), "a"); // perguntou na entrada 2
    expect(dueFollowUp(s, T0 + 41 * MIN)).toBeNull(); // mesma entrada
    s = noteEntry(s, T0 + 100 * MIN).state; // entrada 3
    expect(dueFollowUp(s, T0 + 100 * MIN)?.id).toBe("a");
    s = markAsked(s, "a");
    expect(s.items[0].asks).toBe(MAX_ASKS);
    s = noteEntry(s, T0 + 200 * MIN).state; // entrada 4
    expect(dueFollowUp(s, T0 + 200 * MIN)).toBeNull(); // já perguntou 2 vezes
  });
  it("respondido nunca mais pergunta; passou de 30 dias também não", () => {
    expect(dueFollowUp(markDone(afterSecondEntry(), "a"), T0 + 40 * MIN)).toBeNull();
    expect(dueFollowUp(afterSecondEntry(), T0 + FOLLOW_UP_TTL_MS + 1)).toBeNull();
  });
  it("com vários avisos pendentes pergunta o mais antigo primeiro", () => {
    let s = registerSeen({ lastActiveAt: T0, items: [] }, [ann("velho")], T0);
    s = registerSeen(s, [ann("novo")], T0 + 10 * MIN);
    s = noteEntry(s, T0 + 60 * MIN).state;
    expect(dueFollowUp(s, T0 + 60 * MIN)?.id).toBe("velho");
  });
});

describe("parseFollowUpState (dado torto nunca quebra)", () => {
  it.each([null, undefined, "", "not json", "{}", "[]", '{"items":"x"}', '{"items":[null,1,{"id":""}]}'])(
    "%j vira estado vazio/seguro",
    (raw) => {
      const s = parseFollowUpState(raw as string | null | undefined);
      expect(s.items).toEqual([]);
    },
  );
  it("sanitiza números e mantém o que presta", () => {
    const s = parseFollowUpState(JSON.stringify({ lastActiveAt: 5, items: [{ id: "a", title: 7, entries: -3, asks: "x", done: "yes" }] }));
    expect(s.lastActiveAt).toBe(5);
    expect(s.items[0]).toEqual({ id: "a", title: "", seenAt: 0, entries: 0, asks: 0, askedAtEntry: 0, done: false });
  });
});

describe("armazenamento no aparelho", () => {
  beforeEach(() => localStorage.clear());

  it("fluxo completo: viu o aviso → 2ª entrada → pergunta → respondeu", () => {
    rememberSeenAnnouncements("u1", [ann("a")], T0);
    expect(enterApp("u1", T0 + 5 * MIN).due).toBeNull(); // recarregou
    const second = enterApp("u1", T0 + 60 * MIN);
    expect(second.due?.id).toBe("a");
    recordAsked("u1", "a");
    expect(enterApp("u1", T0 + 61 * MIN).due).toBeNull(); // mesma entrada
    recordAnswered("u1", "a");
    expect(loadFollowUpState("u1").items[0].done).toBe(true);
    expect(enterApp("u1", T0 + 500 * MIN).due).toBeNull();
  });
  it("cada aluno tem o seu estado", () => {
    rememberSeenAnnouncements("u1", [ann("a")], T0);
    expect(loadFollowUpState("u2").items).toEqual([]);
  });
});
