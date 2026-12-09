/**
 * WhatsNewHost.test.tsx — aviso automático de novidades na área do aluno.
 *
 * Cobre: nada a mostrar; exibição + marcação de "visto" na exibição; navegação
 * entre slides; botão "Ver agora" (rota interna validada); desligado no Modo
 * Espelho; falha da API não derruba nada; branch mobile usa o Drawer (vaul).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const fetchPending = vi.fn();
const markSeen = vi.fn();
const navigateMock = vi.fn();
const submitFeedback = vi.fn();

vi.mock("@/hooks/useWhatsNew", () => ({
  fetchPendingAnnouncements: (...a: unknown[]) => fetchPending(...a),
  markAnnouncementsSeen: (...a: unknown[]) => markSeen(...a),
  getStudentUserId: async () => "student-1",
  submitAnnouncementFeedback: (...a: unknown[]) => submitFeedback(...a),
  useAnnouncementHistory: () => ({ data: [], isLoading: false }),
}));
vi.mock("react-router-dom", async (orig) => ({
  ...(await orig<typeof import("react-router-dom")>()),
  useNavigate: () => navigateMock,
}));
// Sem animação de saída nos testes (troca de slide imediata).
vi.mock("framer-motion", async (orig) => ({
  ...(await orig<typeof import("framer-motion")>()),
  useReducedMotion: () => true,
}));

import { WhatsNewHost } from "../WhatsNewHost";

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
  window.dispatchEvent(new Event("resize"));
}

const announcement = (id: string, slides: unknown) => ({
  id, slug: id, title: id, audience: "student", slides, is_active: true,
  published_at: "2026-10-27T12:00:00Z", expires_at: null,
  created_at: "2026-10-27T12:00:00Z", updated_at: "2026-10-27T12:00:00Z",
});

const TWO_SLIDES = [
  { icon: "heart", title: "S.O.S TPM novo", body: "Texto um", cta: { label: "Abrir o S.O.S TPM", route: "/routine?highlight=tool-tpm" } },
  { icon: "book-open", title: "Guia do treino", body: "Texto dois" },
];

beforeEach(() => {
  setViewportWidth(1280);
  fetchPending.mockReset();
  markSeen.mockReset().mockResolvedValue(undefined);
  navigateMock.mockReset();
  submitFeedback.mockReset().mockResolvedValue(undefined);
  try { localStorage.clear(); } catch { /* noop */ }
});
afterEach(async () => {
  cleanup();
  // O Radix (FocusScope) dispara um evento num setTimeout(0) ao desmontar o
  // diálogo. Sem esperar, às vezes ele roda depois do jsdom ser desmontado no
  // fim do arquivo e o CI acusa "Unhandled error" (falha intermitente).
  await new Promise((r) => setTimeout(r, 20));
});

describe("WhatsNewHost", () => {
  it("não mostra nada e não marca nada quando não há pendências", async () => {
    fetchPending.mockResolvedValue([]);
    render(<WhatsNewHost enabled />);
    await waitFor(() => expect(fetchPending).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(markSeen).not.toHaveBeenCalled();
  });

  it("mostra o aviso, marca como visto na EXIBIÇÃO e percorre os slides até 'Entendi'", async () => {
    fetchPending.mockResolvedValue([announcement("a1", TWO_SLIDES)]);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("S.O.S TPM novo")).toBeInTheDocument();
    expect(markSeen).toHaveBeenCalledWith(["a1"]);

    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(await screen.findByText("Guia do treino")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Voltar" }));
    expect(await screen.findByText("S.O.S TPM novo")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Próximo" }));
    await user.click(await screen.findByRole("button", { name: "Entendi" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(markSeen).toHaveBeenCalledTimes(1);
  });

  it("junta os slides de vários avisos e marca todos os ids", async () => {
    fetchPending.mockResolvedValue([
      announcement("a1", [{ title: "Primeiro", body: "x" }]),
      announcement("a2", [{ title: "Segundo", body: "y" }]),
    ]);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);
    expect(await screen.findByText("Primeiro")).toBeInTheDocument();
    expect(markSeen).toHaveBeenCalledWith(["a1", "a2"]);
    await user.click(screen.getByRole("button", { name: "Próximo" }));
    expect(await screen.findByText("Segundo")).toBeInTheDocument();
  });

  it("o botão do slide fecha o aviso e navega para a rota interna", async () => {
    fetchPending.mockResolvedValue([announcement("a1", TWO_SLIDES)]);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);
    await user.click(await screen.findByRole("button", { name: "Abrir o S.O.S TPM" }));
    expect(navigateMock).toHaveBeenCalledWith("/routine?highlight=tool-tpm");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("não renderiza botão quando a rota é externa (conteúdo adulterado)", async () => {
    fetchPending.mockResolvedValue([
      announcement("a1", [{ title: "Ruim", body: "x", cta: { label: "Clique", route: "https://evil.com" } }]),
    ]);
    render(<WhatsNewHost enabled />);
    expect(await screen.findByText("Ruim")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clique" })).toBeNull();
  });

  it("desligado (Modo Espelho): não consulta nem marca nada", async () => {
    render(<WhatsNewHost enabled={false} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(fetchPending).not.toHaveBeenCalled();
    expect(markSeen).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("aviso sem nenhum slide válido é marcado como visto mas não abre nada", async () => {
    fetchPending.mockResolvedValue([announcement("quebrado", [{ title: "", body: "" }])]);
    render(<WhatsNewHost enabled />);
    await waitFor(() => expect(markSeen).toHaveBeenCalledWith(["quebrado"]));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("erro na consulta (ex.: migração ainda não aplicada) é silencioso", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fetchPending.mockRejectedValue(new Error("function does not exist"));
    render(<WhatsNewHost enabled />);
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(screen.queryByRole("dialog")).toBeNull();
    warn.mockRestore();
  });

  it("mobile: usa o Drawer (vaul), não o Dialog", async () => {
    setViewportWidth(390);
    fetchPending.mockResolvedValue([announcement("a1", TWO_SLIDES)]);
    render(<WhatsNewHost enabled />);
    await screen.findByText("S.O.S TPM novo");
    expect(document.querySelector(".rounded-t-\\[10px\\]")).not.toBeNull();
  });
});

describe("Pergunta de acompanhamento (facilitou ou dificultou?)", () => {
  const KEY = "announcement_followups_student-1";
  const MIN = 60_000;
  /** Aluno que já viu o aviso "old" há 1 dia; `awayMin` = há quantos minutos fechou o app. */
  const seed = (awayMin: number, item: Record<string, unknown> = {}) =>
    localStorage.setItem(
      KEY,
      JSON.stringify({
        lastActiveAt: Date.now() - awayMin * MIN,
        items: [{ id: "old", title: "Dieta mais fácil", seenAt: Date.now() - 24 * 60 * MIN, entries: 1, asks: 0, askedAtEntry: 0, done: false, ...item }],
      }),
    );
  const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "null");

  it("1ª entrada: mostra o aviso, guarda que ele pede pergunta e NÃO pergunta ainda", async () => {
    fetchPending.mockResolvedValue([{ ...announcement("a1", TWO_SLIDES), ask_feedback: true }]);
    render(<WhatsNewHost enabled />);
    expect(await screen.findByText("S.O.S TPM novo")).toBeInTheDocument();
    expect(screen.queryByText("Sua opinião conta")).toBeNull();
    await waitFor(() => expect(stored()?.items?.[0]).toMatchObject({ id: "a1", entries: 1, asks: 0, done: false }));
  });

  it("aviso sem ask_feedback não gera pergunta", async () => {
    fetchPending.mockResolvedValue([announcement("a1", TWO_SLIDES)]);
    render(<WhatsNewHost enabled />);
    await screen.findByText("S.O.S TPM novo");
    expect(stored()?.items ?? []).toEqual([]);
  });

  it("2ª entrada (voltou depois de 30+ min): pergunta, grava a resposta e agradece", async () => {
    seed(45);
    fetchPending.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);

    expect(await screen.findByText("Sua opinião conta")).toBeInTheDocument();
    expect(screen.getByText(/Dieta mais fácil/)).toBeInTheDocument();
    const send = screen.getByRole("button", { name: "Enviar" });
    expect(send).toBeDisabled(); // precisa escolher uma resposta
    await user.click(screen.getByRole("radio", { name: "Facilitou" }));
    await user.click(send);

    await waitFor(() => expect(submitFeedback).toHaveBeenCalledWith("old", "easier", null));
    expect(await screen.findByText("Obrigado!")).toBeInTheDocument();
    expect(stored().items[0]).toMatchObject({ entries: 2, done: true });
  });

  it("'Dificultou' pergunta o que ficou difícil e envia o comentário", async () => {
    seed(45);
    fetchPending.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);
    await user.click(await screen.findByRole("radio", { name: "Dificultou" }));
    await user.type(screen.getByLabelText(/O que ficou difícil de entender/), "  não achei a gordura  ");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(submitFeedback).toHaveBeenCalledWith("old", "harder", "não achei a gordura"));
  });

  it("voltou em menos de 30 min (recarregou a página): não conta como entrada, não pergunta", async () => {
    seed(5);
    fetchPending.mockResolvedValue([]);
    render(<WhatsNewHost enabled />);
    await waitFor(() => expect(fetchPending).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("Sua opinião conta")).toBeNull();
    expect(stored().items[0].entries).toBe(1);
  });

  it("'Agora não' fecha sem enviar e não pergunta de novo na mesma entrada", async () => {
    seed(45);
    fetchPending.mockResolvedValue([]);
    const user = userEvent.setup();
    const first = render(<WhatsNewHost enabled />);
    await user.click(await screen.findByRole("button", { name: "Agora não" }));
    await waitFor(() => expect(screen.queryByText("Sua opinião conta")).toBeNull());
    expect(submitFeedback).not.toHaveBeenCalled();
    expect(stored().items[0]).toMatchObject({ asks: 1, done: false });

    first.unmount();
    render(<WhatsNewHost enabled />); // recarregou logo depois: mesma entrada
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("Sua opinião conta")).toBeNull();
  });

  it("se o aviso e a pergunta caem na mesma entrada, a pergunta espera o aviso fechar", async () => {
    seed(45);
    fetchPending.mockResolvedValue([announcement("novo", [{ title: "Novidade nova", body: "texto" }])]);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);
    expect(await screen.findByText("Novidade nova")).toBeInTheDocument();
    expect(screen.queryByText("Sua opinião conta")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Entendi" }));
    expect(await screen.findByText("Sua opinião conta")).toBeInTheDocument();
  });

  it("falha ao enviar: avisa e deixa tentar de novo", async () => {
    seed(45);
    fetchPending.mockResolvedValue([]);
    submitFeedback.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<WhatsNewHost enabled />);
    await user.click(await screen.findByRole("radio", { name: "Ficou igual" }));
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não consegui enviar/);
    expect(stored().items[0].done).toBe(false);
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("Obrigado!")).toBeInTheDocument();
    expect(submitFeedback).toHaveBeenLastCalledWith("old", "same", null);
  });

  it("Modo Espelho (desligado): nunca pergunta nem conta entrada", async () => {
    seed(45);
    render(<WhatsNewHost enabled={false} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("Sua opinião conta")).toBeNull();
    expect(stored().items[0].entries).toBe(1);
  });
});

