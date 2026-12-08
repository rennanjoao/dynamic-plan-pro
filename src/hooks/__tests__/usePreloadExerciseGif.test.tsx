import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ getUrl: vi.fn() }));
vi.mock("@/lib/exerciseLibrary", () => ({ getExerciseGifUrl: h.getUrl }));

import { usePreloadExerciseGif } from "../useExerciseGif";

describe("usePreloadExerciseGif", () => {
  afterEach(() => { vi.restoreAllMocks(); h.getUrl.mockReset(); });

  it("baixa em segundo plano o gif do próximo exercício", async () => {
    h.getUrl.mockResolvedValue("https://cdn/gifs/supino.gif");
    const srcs: string[] = [];
    vi.spyOn(window.Image.prototype, "src", "set").mockImplementation(function (v: string) { srcs.push(v); });
    renderHook(() => usePreloadExerciseGif("Supino reto", "supino-reto"));
    await waitFor(() => expect(srcs).toEqual(["https://cdn/gifs/supino.gif"]));
    expect(h.getUrl).toHaveBeenCalledWith("Supino reto", "supino-reto");
  });

  it("não faz nada sem próximo exercício (último da lista)", () => {
    renderHook(() => usePreloadExerciseGif(undefined, undefined));
    expect(h.getUrl).not.toHaveBeenCalled();
  });

  it("falha na busca do gif não quebra a tela", async () => {
    h.getUrl.mockRejectedValue(new Error("offline"));
    expect(() => renderHook(() => usePreloadExerciseGif("Remada", undefined))).not.toThrow();
    await waitFor(() => expect(h.getUrl).toHaveBeenCalled());
  });
});
