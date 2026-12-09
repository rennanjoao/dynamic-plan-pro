/**
 * announcementFollowUp.ts — pergunta de acompanhamento de uma novidade.
 *
 * Depois que o aluno VÊ um aviso marcado com `ask_feedback`, na 2ª entrada seguinte no app
 * perguntamos: "facilitou ou dificultou a sua compreensão?". Tudo aqui é regra pura (sem rede):
 * o estado fica no aparelho (localStorage) e só a resposta vai para o servidor.
 *
 *  - "Entrada" = abrir o app depois de pelo menos 30 min longe. Recarregar a página ou trocar de
 *    aba por um instante não conta.
 *  - A entrada em que o aviso aparece é a 1ª; a pergunta vem na 2ª.
 *  - Se o aluno fechar sem responder, a pergunta volta numa entrada posterior (no máximo 2 vezes
 *    no total) e some de vez depois de 30 dias.
 */

export const ENTRY_GAP_MS = 30 * 60 * 1000;
export const ENTRIES_BEFORE_ASKING = 2;
export const MAX_ASKS = 2;
export const FOLLOW_UP_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type FeedbackAnswer = "easier" | "same" | "harder";

export const FEEDBACK_LABELS: Record<FeedbackAnswer, string> = {
  easier: "Facilitou",
  same: "Ficou igual",
  harder: "Dificultou",
};

export const MAX_FEEDBACK_COMMENT = 500;

export interface FollowUpItem {
  id: string;
  title: string;
  /** Quando o aluno viu o aviso (ms). */
  seenAt: number;
  /** Quantas entradas já houve desde que viu (a do aviso conta como 1). */
  entries: number;
  /** Quantas vezes a pergunta já foi mostrada. */
  asks: number;
  /** Nº da entrada em que a pergunta foi mostrada pela última vez (0 = nunca). */
  askedAtEntry: number;
  /** Respondeu (ou não precisa mais perguntar). */
  done: boolean;
}

export interface FollowUpState {
  lastActiveAt: number | null;
  items: FollowUpItem[];
}

export const emptyFollowUpState = (): FollowUpState => ({ lastActiveAt: null, items: [] });

const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** Lê o estado guardado; qualquer coisa torta vira "vazio" (nunca quebra o app). */
export function parseFollowUpState(raw: string | null | undefined): FollowUpState {
  if (!raw) return emptyFollowUpState();
  try {
    const v = JSON.parse(raw) as { lastActiveAt?: unknown; items?: unknown };
    const items: FollowUpItem[] = [];
    if (Array.isArray(v?.items)) {
      for (const it of v.items as Record<string, unknown>[]) {
        if (!it || typeof it !== "object" || typeof it.id !== "string" || !it.id) continue;
        items.push({
          id: it.id,
          title: typeof it.title === "string" ? it.title : "",
          seenAt: num(it.seenAt),
          entries: Math.max(0, Math.floor(num(it.entries))),
          asks: Math.max(0, Math.floor(num(it.asks))),
          askedAtEntry: Math.max(0, Math.floor(num(it.askedAtEntry))),
          done: it.done === true,
        });
      }
    }
    return { lastActiveAt: typeof v?.lastActiveAt === "number" ? v.lastActiveAt : null, items };
  } catch {
    return emptyFollowUpState();
  }
}

/** Avisos que acabaram de ser mostrados ao aluno e pedem a pergunta depois (1ª entrada). */
export function registerSeen(
  state: FollowUpState,
  list: ReadonlyArray<{ id: string; title: string; ask_feedback?: boolean | null }>,
  now: number,
): FollowUpState {
  const known = new Set(state.items.map((i) => i.id));
  const added: FollowUpItem[] = [];
  for (const a of list) {
    if (a.ask_feedback !== true || !a.id || known.has(a.id)) continue;
    known.add(a.id);
    added.push({ id: a.id, title: a.title, seenAt: now, entries: 1, asks: 0, askedAtEntry: 0, done: false });
  }
  if (added.length === 0) return state;
  const fresh = state.items.filter((i) => now - i.seenAt <= FOLLOW_UP_TTL_MS);
  // O aluno está no app agora: recarregar logo em seguida não é uma nova entrada.
  return { lastActiveAt: now, items: [...fresh, ...added] };
}

/**
 * O aluno abriu o app (ou voltou a ele). É uma NOVA entrada quando já passaram 30 min desde a
 * última atividade; só então contamos mais uma entrada nos avisos que ainda esperam a pergunta.
 */
export function noteEntry(state: FollowUpState, now: number): { state: FollowUpState; isNewEntry: boolean } {
  const last = state.lastActiveAt;
  const isNewEntry = last === null || now - last >= ENTRY_GAP_MS;
  if (!isNewEntry) return { state: { ...state, lastActiveAt: now }, isNewEntry };
  const items = state.items.map((i) => (i.done ? i : { ...i, entries: i.entries + 1 }));
  return { state: { lastActiveAt: now, items }, isNewEntry };
}

/** Marca que o aluno estava ativo agora (ao sair/esconder o app). */
export function touchActive(state: FollowUpState, now: number): FollowUpState {
  return { ...state, lastActiveAt: now };
}

/** A pergunta que está na hora de fazer (a mais antiga), ou null. */
export function dueFollowUp(state: FollowUpState, now: number): FollowUpItem | null {
  const due = state.items
    .filter(
      (i) =>
        !i.done &&
        i.entries >= ENTRIES_BEFORE_ASKING &&
        i.entries > i.askedAtEntry &&
        i.asks < MAX_ASKS &&
        now - i.seenAt <= FOLLOW_UP_TTL_MS,
    )
    .sort((a, b) => a.seenAt - b.seenAt);
  return due[0] ?? null;
}

const patch = (state: FollowUpState, id: string, fn: (i: FollowUpItem) => FollowUpItem): FollowUpState => ({
  ...state,
  items: state.items.map((i) => (i.id === id ? fn(i) : i)),
});

export const markAsked = (state: FollowUpState, id: string) =>
  patch(state, id, (i) => ({ ...i, asks: i.asks + 1, askedAtEntry: i.entries }));

export const markDone = (state: FollowUpState, id: string) => patch(state, id, (i) => ({ ...i, done: true }));

// ─── Armazenamento no aparelho (nunca pode derrubar o app) ─────────────────────

const storageKey = (uid: string) => `announcement_followups_${uid}`;

export function loadFollowUpState(uid: string): FollowUpState {
  try {
    return parseFollowUpState(localStorage.getItem(storageKey(uid)));
  } catch {
    return emptyFollowUpState();
  }
}

export function saveFollowUpState(uid: string, state: FollowUpState): void {
  try {
    localStorage.setItem(storageKey(uid), JSON.stringify(state));
  } catch {
    /* modo privado / cheio: sem a pergunta, mas o app segue normal */
  }
}

/** Conta a entrada, decide se há pergunta a fazer e já guarda o estado. */
export function enterApp(uid: string, now: number): { due: FollowUpItem | null } {
  const { state } = noteEntry(loadFollowUpState(uid), now);
  saveFollowUpState(uid, state);
  return { due: dueFollowUp(state, now) };
}

/** Guarda os avisos que o aluno acabou de ver e que pedem a pergunta depois. */
export function rememberSeenAnnouncements(
  uid: string,
  list: ReadonlyArray<{ id: string; title: string; ask_feedback?: boolean | null }>,
  now: number,
): void {
  const state = loadFollowUpState(uid);
  const next = registerSeen(state, list, now);
  if (next !== state) saveFollowUpState(uid, next);
}

/** O aluno estava ativo agora (ao esconder o app): a próxima volta mede o tempo a partir daqui. */
export function recordActive(uid: string, now: number): void {
  saveFollowUpState(uid, touchActive(loadFollowUpState(uid), now));
}

/** A pergunta vai ser mostrada agora: conta (para não repetir na mesma entrada). */
export function recordAsked(uid: string, id: string): void {
  saveFollowUpState(uid, markAsked(loadFollowUpState(uid), id));
}

/** O aluno respondeu: nunca mais perguntar. */
export function recordAnswered(uid: string, id: string): void {
  saveFollowUpState(uid, markDone(loadFollowUpState(uid), id));
}

// ─── Painel do Admin: resumo das respostas ─────────────────────────────────────

export interface FeedbackRow {
  announcement_id: string;
  user_id: string;
  answer: string;
  comment: string | null;
  created_at: string;
}

export interface FeedbackSummary {
  easier: number;
  same: number;
  harder: number;
  total: number;
}

/** Quantas respostas de cada tipo cada aviso recebeu (resposta desconhecida é ignorada). */
export function summarizeFeedback(rows: ReadonlyArray<Pick<FeedbackRow, "announcement_id" | "answer">>): Record<string, FeedbackSummary> {
  const out: Record<string, FeedbackSummary> = {};
  for (const r of rows) {
    if (r.answer !== "easier" && r.answer !== "same" && r.answer !== "harder") continue;
    const s = (out[r.announcement_id] ||= { easier: 0, same: 0, harder: 0, total: 0 });
    s[r.answer] += 1;
    s.total += 1;
  }
  return out;
}

