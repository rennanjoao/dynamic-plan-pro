/**
 * WhatsNewDialog.video.test.tsx — slide com vídeo curto, legendado e SEM som.
 * Toca mudo e em loop, pode ser pausado, respeita "menos movimento" e, se o arquivo não
 * carregar, o slide volta ao ícone (o texto continua explicando tudo).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

let reduceMotion = false;
vi.mock("framer-motion", async (orig) => ({
  ...(await orig<typeof import("framer-motion")>()),
  useReducedMotion: () => reduceMotion,
}));

import { WhatsNewDialog } from "../WhatsNewDialog";

const slides = [
  {
    icon: "utensils",
    title: "Dieta mais fácil",
    body: "Veja o que mudou.",
    media: { type: "video" as const, src: "/tutorial/novidade-dieta.mp4", poster: "/tutorial/novidade-dieta.jpg", alt: "Mostra o seletor de opções" },
  },
  { icon: "zap", title: "Segundo slide", body: "Sem vídeo." },
];

const play = vi.fn().mockResolvedValue(undefined);
const pause = vi.fn();

beforeEach(() => {
  reduceMotion = false;
  Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 1280 });
  window.dispatchEvent(new Event("resize"));
  play.mockClear();
  pause.mockClear();
  Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: play });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", { configurable: true, value: pause });
  Object.defineProperty(HTMLMediaElement.prototype, "paused", { configurable: true, get: () => false });
});
afterEach(async () => {
  cleanup();
  await new Promise((r) => setTimeout(r, 20));
});

describe("WhatsNewDialog com vídeo", () => {
  it("mostra o vídeo mudo, em loop, tocando sozinho, com capa e descrição para leitor de tela", async () => {
    render(<WhatsNewDialog open onOpenChange={() => {}} slides={slides} />);
    const video = (await screen.findByTestId("whats-new-video")) as HTMLVideoElement;
    expect(video).toHaveAttribute("src", "/tutorial/novidade-dieta.mp4");
    expect(video).toHaveAttribute("poster", "/tutorial/novidade-dieta.jpg");
    expect(video).toHaveAttribute("aria-label", "Mostra o seletor de opções");
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.autoplay).toBe(true);
    // o ícone grande dá lugar ao vídeo
    expect(screen.queryByText("Dieta mais fácil")).toBeInTheDocument();
  });

  it("botão pausa e reproduz", async () => {
    const user = userEvent.setup();
    render(<WhatsNewDialog open onOpenChange={() => {}} slides={slides} />);
    await user.click(await screen.findByRole("button", { name: "Pausar vídeo" }));
    expect(pause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Reproduzir vídeo" })).toBeInTheDocument();
  });

  it("menos movimento: não toca sozinho (o aluno aperta play se quiser)", async () => {
    reduceMotion = true;
    render(<WhatsNewDialog open onOpenChange={() => {}} slides={slides} />);
    const video = (await screen.findByTestId("whats-new-video")) as HTMLVideoElement;
    expect(video.autoplay).toBe(false);
    expect(screen.getByRole("button", { name: "Reproduzir vídeo" })).toBeInTheDocument();
  });

  it("arquivo que não carrega: some o vídeo e o slide segue só com o texto", async () => {
    render(<WhatsNewDialog open onOpenChange={() => {}} slides={slides} />);
    fireEvent.error(await screen.findByTestId("whats-new-video"));
    expect(screen.queryByTestId("whats-new-video")).toBeNull();
    expect(screen.queryByRole("button", { name: /vídeo/i })).toBeNull();
    expect(screen.getByText("Veja o que mudou.")).toBeInTheDocument();
  });

  it("slide sem mídia não tem vídeo", async () => {
    const user = userEvent.setup();
    render(<WhatsNewDialog open onOpenChange={() => {}} slides={slides} />);
    await user.click(await screen.findByRole("button", { name: "Próximo" }));
    expect(await screen.findByText("Segundo slide")).toBeInTheDocument();
    expect(screen.queryByTestId("whats-new-video")).toBeNull();
  });
});
