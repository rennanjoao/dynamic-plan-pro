import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { tutorialFromParam, type TutorialKey } from "@/lib/tutorialVideos";

/**
 * O botão do aviso de novidades ("Assistir ao vídeo") leva para `/student-area?tutorial=<chave>`.
 * Abre o vídeo pedido (só chaves que existem) e limpa o parâmetro, sem mexer nos outros
 * (ex.: previewAs do Modo Espelho). No Modo Espelho do coach o vídeo não abre.
 */
export function useTutorialFromUrl(onOpen: (key: TutorialKey) => void, disabled: boolean): void {
  const [searchParams, setSearchParams] = useSearchParams();
  const param = searchParams.get("tutorial");

  useEffect(() => {
    if (param === null) return;
    const key = tutorialFromParam(param);
    if (key && !disabled) onOpen(key);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("tutorial");
      return next;
    }, { replace: true });
    // onOpen vem de um setState estável; só o parâmetro e o modo espelho disparam o efeito.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [param, disabled, setSearchParams]);
}
