/**
 * AnnouncementsAdmin.test.tsx — Admin > Novidades: pergunta "facilitou ou dificultou?" e vídeo.
 *  - a lista mostra o resumo das respostas e abre cada resposta (com nome e comentário);
 *  - salvar com a pergunta ligada grava `ask_feedback` e o vídeo do slide;
 *  - SQL novo ainda não rodado (coluna inexistente): salva sem a pergunta, avisa e não trava.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const tables: Record<string, unknown[]> = {};
const writes: { table: string; kind: "insert" | "update"; body: Record<string, unknown> }[] = [];
let writeErrors: ({ message: string; code?: string } | null)[] = [];

function builder(table: string) {
  const b: any = {
    select: () => b,
    order: () => b,
    limit: () => b,
    in: () => b,
    eq: () => b,
    insert: (body: Record<string, unknown>) => {
      writes.push({ table, kind: "insert", body });
      return Promise.resolve({ error: writeErrors.shift() ?? null });
    },
    update: (body: Record<string, unknown>) => {
      writes.push({ table, kind: "update", body });
      return b.eq();
    },
    then: (res: (v: unknown) => unknown) => res({ data: tables[table] ?? [], error: null }),
  };
  return b;
}
vi.mock("@/integrations/supabase/untyped", () => ({ sb: { from: (t: string) => builder(t) } }));

const toastWarning = vi.fn();
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: (...a: unknown[]) => toastWarning(...a), info: vi.fn() } }));

import { AnnouncementsAdmin } from "../AnnouncementsAdmin";

const announcement = {
  id: "a1", slug: "dieta-mais-facil", title: "Dieta mais fácil", audience: "student", is_active: true, ask_feedback: true,
  published_at: "2026-12-08T12:00:00Z", expires_at: null, created_at: "2026-12-08T12:00:00Z", updated_at: "2026-12-08T12:00:00Z",
  slides: [{ icon: "utensils", title: "Opções", body: "Texto", media: { type: "video", src: "/tutorial/novidade-dieta.mp4" } }],
};

function renderAdmin() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AnnouncementsAdmin />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  for (const k of Object.keys(tables)) delete tables[k];
  writes.length = 0;
  writeErrors = [];
  toastWarning.mockClear();
  tables.app_announcements = [announcement];
  tables.announcement_views = [{ announcement_id: "a1" }, { announcement_id: "a1" }];
  tables.announcement_feedback = [
    { announcement_id: "a1", user_id: "u1", answer: "easier", comment: null, created_at: "2026-12-09T10:00:00Z" },
    { announcement_id: "a1", user_id: "u2", answer: "harder", comment: "Não achei a gordura", created_at: "2026-12-09T11:00:00Z" },
    { announcement_id: "a1", user_id: "u3", answer: "same", comment: null, created_at: "2026-12-09T12:00:00Z" },
  ];
  tables.profiles = [{ user_id: "u1", full_name: "Ana Souza" }, { user_id: "u2", full_name: "Bruno Lima" }];
});

describe("Admin > Novidades: respostas", () => {
  it("mostra o resumo na lista e abre as respostas com nome e comentário", async () => {
    const user = userEvent.setup();
    renderAdmin();
    const summary = await screen.findByTestId("feedback-summary-dieta-mais-facil");
    await waitFor(() => expect(summary.textContent).toMatch(/3 resposta\(s\): 1 facilitou · 1 igual · 1 dificultou/));

    await user.click(screen.getByRole("button", { name: "Ver respostas de Dieta mais fácil" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Não achei a gordura")).toBeInTheDocument();
    expect(await within(dialog).findByText("Bruno Lima")).toBeInTheDocument();
    expect(within(dialog).getByText("Dificultou")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Aluno")).toHaveLength(1); // perfil que não deu para ler
  });

  it("sem a tabela de respostas (SQL ainda não rodado) a lista segue funcionando", async () => {
    tables.announcement_feedback = [];
    renderAdmin();
    const summary = await screen.findByTestId("feedback-summary-dieta-mais-facil");
    expect(summary.textContent).toMatch(/nenhuma resposta ainda/);
  });
});

describe("Admin > Novidades: salvar", () => {
  async function fillNewAnnouncement(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: /Nova novidade/ }));
    await user.type(await screen.findByLabelText(/Título interno/), "Teste de vídeo");
    await user.type(screen.getByLabelText("Título do slide"), "Slide um");
    await user.type(screen.getByLabelText(/Para que serve/), "Corpo do slide");
    await user.type(screen.getByLabelText(/Vídeo curto sem fala/), "/tutorial/novidade-dieta.mp4");
    await user.click(screen.getByRole("switch", { name: "Perguntar se facilitou ou dificultou" }));
  }

  it("grava a pergunta (ask_feedback) e o vídeo do slide", async () => {
    const user = userEvent.setup();
    renderAdmin();
    await fillNewAnnouncement(user);
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0].body).toMatchObject({ ask_feedback: true, slug: "teste-de-video" });
    expect((writes[0].body.slides as any[])[0].media).toEqual({
      type: "video", src: "/tutorial/novidade-dieta.mp4", poster: null, alt: null,
    });
  });

  it("coluna ask_feedback ainda não existe: salva sem a pergunta e avisa", async () => {
    writeErrors = [{ message: "Could not find the 'ask_feedback' column of 'app_announcements' in the schema cache", code: "PGRST204" }];
    const user = userEvent.setup();
    renderAdmin();
    await fillNewAnnouncement(user);
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[0].body).toHaveProperty("ask_feedback", true);
    expect(writes[1].body).not.toHaveProperty("ask_feedback");
    await waitFor(() => expect(toastWarning).toHaveBeenCalledWith(expect.stringMatching(/SQL novo/)));
  });

  it("caminho de vídeo inválido é barrado antes de salvar", async () => {
    const user = userEvent.setup();
    renderAdmin();
    await user.click(await screen.findByRole("button", { name: /Nova novidade/ }));
    await user.type(await screen.findByLabelText(/Título interno/), "Ruim");
    await user.type(screen.getByLabelText("Título do slide"), "S");
    await user.type(screen.getByLabelText(/Para que serve/), "C");
    await user.type(screen.getByLabelText(/Vídeo curto sem fala/), "https://evil.com/v.mp4");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    expect(writes).toHaveLength(0);
  });
});
