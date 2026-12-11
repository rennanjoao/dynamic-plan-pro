import { describe, expect, it, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TutorialVideoDialog from "@/components/student/TutorialVideoDialog";

describe("TutorialVideoDialog", () => {
  beforeEach(() => localStorage.clear());
  it("acelera o vídeo e lembra a escolha", () => {
    const { unmount } = render(<TutorialVideoDialog video="dieta" onClose={() => {}} />);
    expect(screen.getByRole("radio", { name: "1x" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "1,5x" }));
    expect(screen.getByRole("radio", { name: "1,5x" })).toHaveAttribute("aria-checked", "true");
    expect(localStorage.getItem("tutorial_video_rate")).toBe("1.5");
    unmount();
    render(<TutorialVideoDialog video="treino" onClose={() => {}} />);
    expect(screen.getByRole("radio", { name: "1,5x" })).toHaveAttribute("aria-checked", "true");
  });

  it("abre o vídeo de novidades do treino com som e controles, e mostra o subtítulo no lugar do texto de boas-vindas", () => {
    render(<TutorialVideoDialog video="novidadeTreino" onClose={() => {}} />);
    const video = screen.getByTestId("tutorial-video") as HTMLVideoElement;
    expect(video.getAttribute("src")).toBe("/tutorial/novidade-treino.mp4");
    expect(video.controls).toBe(true);
    expect(video.muted).toBe(false);
    expect(screen.getByText("Novidades do treino")).toBeInTheDocument();
    expect(screen.getByText("RIR e cadência")).toBeInTheDocument();
  });
});
