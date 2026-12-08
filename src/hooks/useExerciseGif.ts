import { useEffect, useState } from "react";
import { getExerciseGifUrl } from "@/lib/exerciseLibrary";

/**
 * Busca a URL do gif do exercício (ou null se não achar match na biblioteca).
 * Se `gifKey` for informado, tenta primeiro o match exato pela chave (garantido pelo coach
 * ao prescrever). Caso contrário, cai no fallback histórico por nome.
 */
export function useExerciseGif(
  exerciseName: string | undefined | null,
  gifKey?: string | null,
) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!exerciseName && !gifKey) {
      setUrl(null);
      return;
    }
    getExerciseGifUrl(exerciseName ?? "", gifKey ?? undefined).then((u) => {
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [exerciseName, gifKey]);

  return url;
}

/**
 * Baixa em segundo plano o GIF do próximo exercício (o navegador guarda no
 * cache), para a troca de exercício no Modo Treino aparecer na hora, mesmo no
 * 4G da academia. Só 1 GIF por vez; falha em silêncio.
 */
export function usePreloadExerciseGif(
  exerciseName: string | undefined | null,
  gifKey?: string | null,
) {
  useEffect(() => {
    if (!exerciseName && !gifKey) return;
    let alive = true;
    let img: HTMLImageElement | null = null;
    getExerciseGifUrl(exerciseName ?? "", gifKey ?? undefined)
      .then((u) => {
        if (!alive || !u || typeof Image === "undefined") return;
        img = new Image();
        img.decoding = "async";
        img.src = u;
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      img = null;
    };
  }, [exerciseName, gifKey]);
}
