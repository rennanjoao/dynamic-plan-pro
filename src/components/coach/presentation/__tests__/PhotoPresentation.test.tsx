import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import PhotoPresentation from "../PhotoPresentation";

const photos = (tag: string) => ({
  frente: `https://x/${tag}-f.jpg`, costas: `https://x/${tag}-c.jpg`,
  lateral_dir: `https://x/${tag}-d.jpg`, lateral_esq: `https://x/${tag}-e.jpg`,
});

// Ombro da direita da imagem mais alto: de frente, é o esquerdo do aluno.
const body = vi.hoisted(() => {
  const landmarks = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const set = (i: number, x: number, y: number) => { landmarks[i] = { x, y, visibility: 1 }; };
  set(11, 0.65, 0.22); set(12, 0.35, 0.26);
  return { landmarks, width: 1000, height: 1000 };
});
const detectBody = vi.hoisted(() => vi.fn(async (url: string) => (url.endsWith("-f.jpg") ? body : null)));
vi.mock("@/lib/poseDetector", () => ({ detectBody }));

vi.mock("@/hooks/usePostureQuickChecks", () => ({
  usePostureAiSuggestion: () => ({ isLoading: false, data: { suggestion: null, unavailable: false } }),
  useRequestPostureAi: () => ({ isPending: false, mutate: () => {} }),
  usePostureSources: () => ({
    isLoading: false,
    isError: false,
    data: [
      { kind: "checkin", id: "c2", date: "2026-12-23T12:00:00Z", photos: photos("atual"), label: "" },
      { kind: "checkin", id: "c1", date: "2026-12-08T12:00:00Z", photos: photos("ant"), label: "" },
      { kind: "anamnesis", id: "a", date: "2026-10-05T12:00:00Z", photos: photos("anam"), label: "" },
    ],
  }),
}));

const keys = () => screen.getAllByTestId("presentation-panel").map((p) => p.getAttribute("data-photo"));
const open = (onClose = () => {}) => render(<PhotoPresentation studentId="s1" studentName="Marina Exemplo Silva" onClose={onClose} />);

describe("PhotoPresentation", () => {
  it("abre com as 4 fotos atuais e só o primeiro nome", () => {
    open();
    expect(screen.getByRole("heading").textContent).toBe("Marina");
    expect(screen.queryByText(/Exemplo Silva/)).toBeNull();
    expect(keys()).toEqual(["checkin:c2/frente", "checkin:c2/costas", "checkin:c2/lateral_dir", "checkin:c2/lateral_esq"]);
    expect(document.body.classList.contains("presentation-open")).toBe(true);
  });

  it("atalhos, escolha livre de data/ângulo e anamnese como anterior", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "4 anteriores" }));
    expect(keys().every((k) => k?.startsWith("checkin:c1/"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Antes × depois" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Ângulo" })).getByRole("button", { name: "Costas" }));
    expect(keys()).toEqual(["checkin:c1/costas", "checkin:c2/costas"]);
    fireEvent.change(screen.getByLabelText("Envio anterior"), { target: { value: "anamnesis:a" } });
    expect(keys()).toEqual(["anamnesis:a/costas", "checkin:c2/costas"]);
    fireEvent.change(screen.getByLabelText("Ângulo da foto 2"), { target: { value: "frente" } });
    expect(keys()).toEqual(["anamnesis:a/costas", "checkin:c2/frente"]);
    fireEvent.click(screen.getByRole("button", { name: "4 fotos" }));
    expect(keys()).toHaveLength(4);
    expect(new Set(keys()).size).toBe(4);
    fireEvent.click(screen.getByRole("button", { name: "1 foto" }));
    expect(keys()).toEqual(["anamnesis:a/costas"]);
  });

  it("fecha pelo botão e libera os avisos do sistema", () => {
    const onClose = vi.fn();
    const view = open(onClose);
    fireEvent.click(screen.getByRole("button", { name: "Fechar apresentação" }));
    expect(onClose).toHaveBeenCalled();
    view.unmount();
    expect(document.body.classList.contains("presentation-open")).toBe(false);
  });

  it("sugestões: nada roda antes de pedir, e só o aceito fica na tela", async () => {
    open();
    expect(detectBody).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "O que verificar" }));
    const item = await screen.findByTestId("review-item");
    expect(item.textContent).toMatch(/ombro esquerdo/);
    await waitFor(() => expect(detectBody).toHaveBeenCalledTimes(4));
    expect(await screen.findByText(/Não achei o corpo em: costas/)).toBeTruthy();
    fireEvent.click(within(item).getByRole("button", { name: "Aceitar" }));
    fireEvent.click(screen.getByRole("button", { name: "Fechar a lista" }));
    expect(screen.queryByTestId("review-item")).toBeNull();
  });
});
