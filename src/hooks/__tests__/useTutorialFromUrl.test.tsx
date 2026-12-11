import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useTutorialFromUrl } from "@/hooks/useTutorialFromUrl";

function setup(url: string, disabled = false) {
  const onOpen = vi.fn();
  const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>;
  const { result } = renderHook(
    () => {
      useTutorialFromUrl(onOpen, disabled);
      return useLocation();
    },
    { wrapper },
  );
  return { onOpen, location: () => result.current };
}

describe("useTutorialFromUrl", () => {
  it("abre o vídeo pedido e limpa o parâmetro", () => {
    const { onOpen, location } = setup("/student-area?tutorial=novidadeTreino");
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith("novidadeTreino");
    expect(location().search).toBe("");
  });

  it("mantém os outros parâmetros", () => {
    const { onOpen, location } = setup("/student-area?previewAs=abc&tutorial=dieta&draftPreview=1");
    expect(onOpen).toHaveBeenCalledWith("dieta");
    expect(new URLSearchParams(location().search).get("previewAs")).toBe("abc");
    expect(new URLSearchParams(location().search).get("draftPreview")).toBe("1");
    expect(new URLSearchParams(location().search).has("tutorial")).toBe(false);
  });

  it("ignora chave que não existe, mas limpa o parâmetro", () => {
    const { onOpen, location } = setup("/student-area?tutorial=qualquer-coisa");
    expect(onOpen).not.toHaveBeenCalled();
    expect(location().search).toBe("");
  });

  it("no Modo Espelho do coach não abre o vídeo", () => {
    const { onOpen, location } = setup("/student-area?previewAs=abc&tutorial=novidadeTreino", true);
    expect(onOpen).not.toHaveBeenCalled();
    expect(new URLSearchParams(location().search).get("previewAs")).toBe("abc");
    expect(new URLSearchParams(location().search).has("tutorial")).toBe(false);
  });

  it("sem parâmetro não faz nada", () => {
    const { onOpen, location } = setup("/student-area");
    expect(onOpen).not.toHaveBeenCalled();
    expect(location().search).toBe("");
  });
});
