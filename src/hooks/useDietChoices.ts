import { useCallback, useEffect, useState } from "react";

/**
 * useDietChoices — o que o aluno escolheu HOJE na dieta: qual opção de cada refeição
 * ("Opção 2") e quais trocas de alimento (banana → mamão). Vale só para o dia e fica só no
 * aparelho (localStorage); nada vai para o banco e o plano do coach não muda.
 */
interface Stored {
  day: string;
  /** índice da refeição → índice da opção escolhida */
  opt: Record<string, number>;
  /** "refeição:opção:grupo:alimento" → índice da troca escolhida */
  swap: Record<string, number>;
}

const storageKey = (userId: string | null | undefined) => `diet_choices_${userId ?? "anon"}`;
const empty = (day: string): Stored => ({ day, opt: {}, swap: {} });

function read(userId: string | null | undefined, day: string): Stored {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(userId)) ?? "null");
    if (raw && raw.day === day && raw.opt && typeof raw.opt === "object" && raw.swap && typeof raw.swap === "object") {
      return { day, opt: raw.opt, swap: raw.swap };
    }
  } catch { /* noop */ }
  return empty(day);
}

export function useDietChoices(userId: string | null | undefined, dayKey: string) {
  const [state, setState] = useState<Stored>(() => read(userId, dayKey));

  // Identificou o aluno (ou virou o dia): recupera o que ele já tinha escolhido.
  useEffect(() => {
    setState(read(userId, dayKey));
  }, [userId, dayKey]);

  const update = useCallback((fn: (prev: Stored) => Stored) => {
    setState((prev) => {
      const next = fn(prev.day === dayKey ? prev : empty(dayKey));
      try { localStorage.setItem(storageKey(userId), JSON.stringify(next)); } catch { /* noop */ }
      return next;
    });
  }, [userId, dayKey]);

  const setOption = useCallback((mealIndex: number, optIdx: number) => {
    update((prev) => ({ ...prev, opt: { ...prev.opt, [mealIndex]: optIdx } }));
  }, [update]);

  const setSwap = useCallback((key: string, altIdx: number | null) => {
    update((prev) => {
      const swap = { ...prev.swap };
      if (altIdx === null) delete swap[key];
      else swap[key] = altIdx;
      return { ...prev, swap };
    });
  }, [update]);

  const optionFor = useCallback((mealIndex: number): number => state.opt[mealIndex] ?? 0, [state]);
  const swapFor = useCallback((key: string): number | null => (key in state.swap ? state.swap[key] : null), [state]);

  return { optionFor, swapFor, setOption, setSwap };
}
