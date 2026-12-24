/** Estado dos pontos sugeridos. Vive só enquanto a apresentação está aberta. */
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { usePostureAiSuggestion, useRequestPostureAi, type PostureSourceOption } from "@/hooks/usePostureQuickChecks";
import { detectBody } from "@/lib/poseDetector";
import { resolveMediaUrl } from "@/lib/studentMedia";
import { manualMarker, mergeMarkers, suggestMarkers, type Marker, type PhotoBody } from "@/lib/postureMarkers";
import { POSES, POSE_NAME, sourceKey } from "@/lib/presentation";
import type { PhotoPose, Pt } from "@/lib/photoAnnotations";

type Bodies = Partial<Record<PhotoPose, PhotoBody | null>>;
interface Search { source: string; bodies: Bodies; running: boolean; failed: boolean }

export function usePostureMarkers(source: PostureSourceOption | undefined, active: boolean) {
  const key = source ? sourceKey(source) : "";
  const checkInId = source?.kind === "checkin" ? source.id : null;
  const ai = usePostureAiSuggestion(active ? checkInId : null);
  const ask = useRequestPostureAi();
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [search, setSearch] = useState<Search>({ source: "", bodies: {}, running: false, failed: false });
  const dismissed = useRef(new Set<string>());
  const moved = useRef(new Set<string>());
  const started = useRef("");
  // Os efeitos abaixo reagem à chave do envio, não à identidade do objeto: senão
  // cada nova leitura da lista reprocessaria (ou entraria em laço).
  const latest = useRef(source);
  latest.current = source;

  // Procura o corpo nas fotos do envio, uma vez, quando a lista é aberta.
  useEffect(() => {
    const source = latest.current;
    if (!active || !source || started.current === key) return;
    started.current = key;
    setSearch({ source: key, bodies: {}, running: true, failed: false });
    void (async () => {
      const bodies: Bodies = {};
      let failed = false;
      for (const pose of POSES) {
        const photo = source.photos[pose];
        if (!photo) continue;
        try {
          bodies[pose] = await detectBody(await resolveMediaUrl(photo));
        } catch {
          failed = true;
        }
      }
      if (failed) started.current = ""; // reabrir a lista tenta de novo
      setSearch({ source: key, bodies, running: false, failed });
    })();
  }, [active, key]);

  const searched = search.source === key && !search.running;
  const suggestion = ai.data?.suggestion ?? null;
  useEffect(() => {
    const source = latest.current;
    if (!searched || !source || ai.isLoading) return;
    const suggested = suggestMarkers(key, source.photos, search.bodies, suggestion);
    setMarkers((m) => mergeMarkers(m, suggested, dismissed.current, moved.current));
  }, [searched, key, search.bodies, suggestion, ai.isLoading]);

  const own = markers.filter((m) => m.photo.startsWith(`${key}/`));
  return {
    markers: own,
    searching: search.running,
    detectorFailed: search.failed,
    notFound: searched ? POSES.filter((p) => search.bodies[p] === null).map((p) => POSE_NAME[p].toLowerCase()) : [],
    canAskAi: !!checkInId && !ai.isLoading && !suggestion && !ai.data?.unavailable && POSES.every((p) => !!source?.photos[p]),
    askingAi: ask.isPending,
    askAi: () => checkInId && ask.mutate(checkInId, { onError: (e) => toast.error(e.message) }),
    accept: (id: string, accepted: boolean) => setMarkers((m) => m.map((x) => (x.id === id ? { ...x, accepted } : x))),
    remove: (id: string) => {
      dismissed.current.add(id);
      setMarkers((m) => m.filter((x) => x.id !== id));
    },
    add: (deviation: string) => {
      if (!source) return;
      const id = `${key}:${deviation}`;
      dismissed.current.delete(id);
      const marker = manualMarker(deviation, key, source.photos, search.source === key ? search.bodies : {}, id);
      if (marker) setMarkers((m) => mergeMarkers(m.filter((x) => x.id !== id), [marker], new Set(), moved.current));
    },
    move: (id: string, at: Pt) => {
      moved.current.add(id);
      setMarkers((m) => m.map((x) => (x.id === id ? { ...x, at } : x)));
    },
  };
}
