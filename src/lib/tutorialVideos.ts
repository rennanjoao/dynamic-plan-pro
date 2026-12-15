/**
 * Vídeos-tutorial do app do aluno (arquivos em public/tutorial).
 *
 * - "completo" (boas-vindas) abre sozinho só para ALUNO NOVO: quem abriu o protocolo pela primeira
 *   vez depois do lançamento do vídeo (ver `isNewStudentForWelcome`). Aluno ativo não recebe.
 * - Depois, os vídeos ficam com o Agente Elite Prime: a aluna pede ("vídeo da dieta",
 *   "como usar o treino") e o chat mostra o botão do vídeo certo.
 */
export type TutorialKey = "completo" | "abertura" | "dieta" | "ferramentas" | "treino" | "novidadeTreino" | "outros";

export interface TutorialVideo {
  key: TutorialKey;
  title: string;
  subtitle: string;
  src: string;
}

export const TUTORIAL_VIDEOS: Record<TutorialKey, TutorialVideo> = {
  completo: { key: "completo", title: "Como usar o app", subtitle: "Passo a passo completo", src: "/tutorial/boas-vindas.mp4" },
  abertura: { key: "abertura", title: "Tela inicial", subtitle: "Alertas, cards e Agente", src: "/tutorial/abertura.mp4" },
  dieta: { key: "dieta", title: "Dieta", subtitle: "Carbo, cru/cozido e substituições", src: "/tutorial/dieta.mp4" },
  ferramentas: { key: "ferramentas", title: "Ferramentas da dieta", subtitle: "TACO, proteínas, FODMAP e S.O.S", src: "/tutorial/ferramentas.mp4" },
  treino: { key: "treino", title: "Treino", subtitle: "Periodização e modo treino", src: "/tutorial/treino.mp4" },
  novidadeTreino: { key: "novidadeTreino", title: "Novidades do treino", subtitle: "RIR e cadência", src: "/tutorial/novidade-treino.mp4" },
  outros: { key: "outros", title: "Outros cards", subtitle: "Diretrizes, evolução, check-in e compras", src: "/tutorial/outros.mp4" },
};

export const SECTION_ORDER: TutorialKey[] = ["abertura", "dieta", "ferramentas", "treino", "novidadeTreino", "outros"];

/** Aceita só uma chave de vídeo que existe (usado no link do aviso de novidades: ?tutorial=novidadeTreino). */
export function tutorialFromParam(value: string | null | undefined): TutorialKey | null {
  if (!value || !Object.prototype.hasOwnProperty.call(TUTORIAL_VIDEOS, value)) return null;
  return value as TutorialKey;
}

function norm(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

const SECTION_WORDS: [TutorialKey, RegExp][] = [
  ["ferramentas", /\b(ferrament|taco|calculadora|fodmap|food ?map|s\.?o\.?s|tpm|valvula|tabela de prote)/],
  ["dieta", /\b(dieta|refeic|aliment|carbo|cru|cozido|substitu|marmita)/],
  ["treino", /\b(treino|periodiz|modo treino|serie|exercicio|carga|semana corrida|cronometro)/],
  ["outros", /\b(diretriz|suplement|evolu|check-?in|lista de compra|compras|mercado)/],
  ["abertura", /\b(tela inicial|inicio|alerta|cards?|agente|whats)/],
];

const NOVIDADE_TREINO_WORDS = /\b(rir|cadencia|novidades? (do|no|de|da) (seu )?treino)\b/;

/**
 * A mensagem pede um vídeo/tutorial do app? Devolve os vídeos a mostrar
 * (da seção citada, ou todos), ou null quando não é um pedido de vídeo.
 */
export function matchTutorialRequest(text: string): TutorialKey[] | null {
  const t = norm(text);
  const asksVideo = /\b(video|videos|tutorial|tutoriais|aula)\b/.test(t)
    || /\b(como (usar|uso|funciona|mexer)|me ensina|nao sei usar)\b.*\b(app|aplicativo|plataforma)\b/.test(t);
  if (!asksVideo) return null;
  // "vídeo da cadência / do RIR / das novidades do treino" é mais específico que "treino": mostra só esse.
  if (NOVIDADE_TREINO_WORDS.test(t)) return ["novidadeTreino"];
  const found = SECTION_WORDS.filter(([, re]) => re.test(t)).map(([k]) => k);
  if (found.length) return found;
  return ["completo", ...SECTION_ORDER];
}

/**
 * Lançamento do vídeo de boas-vindas (11/12/2026, 18:30 em Brasília). Aluno que abriu o protocolo
 * antes disso já é aluno ativo e não recebe o vídeo sozinho (ele continua disponível pelo Agente).
 */
export const WELCOME_VIDEO_FROM_MS = Date.parse("2026-12-11T21:30:00Z");
/** Depois de alguns dias da 1ª abertura o aluno não é mais "novo" (ex.: entrou em outro aparelho). */
export const WELCOME_VIDEO_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * O vídeo de boas-vindas abre sozinho só para aluno novo.
 * `firstOpenedAt` = data da 1ª abertura do protocolo (`protocols.student_first_viewed_at`, a mais antiga):
 * - `undefined` (ainda carregando ou erro) → não abre;
 * - `null` (nunca abriu o protocolo) → novo;
 * - data → novo só se foi depois do lançamento do vídeo e nos últimos dias.
 */
export function isNewStudentForWelcome(firstOpenedAt: string | null | undefined, now: number = Date.now()): boolean {
  if (firstOpenedAt === undefined) return false;
  if (firstOpenedAt === null) return true;
  const t = Date.parse(firstOpenedAt);
  if (!Number.isFinite(t)) return false;
  return t >= WELCOME_VIDEO_FROM_MS && now - t <= WELCOME_VIDEO_WINDOW_MS;
}

export const tutorialSeenKey = (uid: string) => `tutorial_video_seen_${uid}`;

export function wasTutorialSeen(uid: string): boolean {
  try { return localStorage.getItem(tutorialSeenKey(uid)) === "1"; } catch { return true; }
}

export function markTutorialSeen(uid: string): void {
  try { localStorage.setItem(tutorialSeenKey(uid), "1"); } catch { /* noop */ }
}
