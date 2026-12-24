/** Lista do que verificar: o treinador aceita, apaga ou acrescenta. */
import { Check, Loader2, Sparkles, Trash2, X } from "lucide-react";
import { POSTURE_DEVIATIONS, POSTURE_DISCLAIMER } from "@/lib/postureQuick";
import type { Marker } from "@/lib/postureMarkers";
import { cn } from "@/lib/utils";

export interface PostureReviewProps {
  markers: Marker[];
  searching: boolean;
  detectorFailed: boolean;
  notFound: string[];
  canAskAi: boolean;
  askingAi: boolean;
  onAskAi: () => void;
  onAccept: (id: string, accepted: boolean) => void;
  onRemove: (id: string) => void;
  onAdd: (key: string) => void;
  onClose: () => void;
}

const ORIGIN: Record<Marker["origin"], string> = {
  ia: "leitura da IA", medida: "medido na foto", "ia e medida": "IA e foto", manual: "marcado por você",
};

export default function PostureReview({
  markers, searching, detectorFailed, notFound, canAskAi, askingAi, onAskAi, onAccept, onRemove, onAdd, onClose,
}: PostureReviewProps) {
  const missing = POSTURE_DEVIATIONS.filter((d) => !markers.some((m) => m.key === d.key));
  return (
    <aside
      aria-label="O que verificar"
      className="flex max-h-[40vh] w-full flex-col gap-2 overflow-y-auto border-t border-white/10 p-3 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">O que verificar</h2>
        <button type="button" aria-label="Fechar a lista" onClick={onClose} className="rounded p-1 text-white/70 hover:bg-white/10">
          <X className="w-4 h-4" />
        </button>
      </div>

      {searching && (
        <p className="flex items-center gap-2 text-xs text-white/70"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Procurando o corpo nas fotos…</p>
      )}
      {detectorFailed && <p className="text-xs text-amber-300">Não consegui abrir o detector agora (confira a internet). Os pontos ficam em posição aproximada: arraste.</p>}
      {notFound.length > 0 && <p className="text-xs text-amber-300">Não achei o corpo em: {notFound.join(", ")}. Arraste os pontos se precisar.</p>}
      {canAskAi && (
        <button type="button" onClick={onAskAi} disabled={askingAi} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-black disabled:opacity-60">
          {askingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />} Pedir leitura da IA
        </button>
      )}
      {!searching && markers.length === 0 && <p className="text-xs text-white/60">Nada sugerido. Acrescente um ponto se quiser.</p>}

      <ol className="space-y-2">
        {markers.map((m, i) => {
          const guidance = POSTURE_DEVIATIONS.find((d) => d.key === m.key)?.guidance;
          return (
            <li key={m.id} data-testid="review-item" data-accepted={m.accepted} className={cn("rounded-lg border p-2 space-y-1.5", m.accepted ? "border-white/40 bg-white/10" : "border-white/15 border-dashed")}>
              <div className="flex items-start gap-2">
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-black", m.grade === "marked" ? "bg-red-400" : "bg-amber-400")}>{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold leading-tight">{m.label}</p>
                  <p className="text-[10px] uppercase tracking-wider text-white/50">Verificar · {ORIGIN[m.origin]}</p>
                </div>
              </div>
              {m.text && <p className="text-xs text-white/75">{m.text}</p>}
              {guidance && (
                <details className="text-xs text-white/75">
                  <summary className="cursor-pointer text-white/90">Testar, favorecer, evitar</summary>
                  <p className="mt-1"><strong>Testar:</strong> {guidance.test}</p>
                  <p><strong>Favorecer:</strong> {guidance.favor}</p>
                  <p><strong>Evitar:</strong> {guidance.avoid}</p>
                </details>
              )}
              <div className="flex gap-1.5">
                <button type="button" aria-pressed={m.accepted} onClick={() => onAccept(m.id, !m.accepted)} className={cn("inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md text-xs font-semibold", m.accepted ? "bg-emerald-500 text-black" : "bg-white/15 hover:bg-white/25")}>
                  <Check className="w-3.5 h-3.5" /> {m.accepted ? "Na tela" : "Aceitar"}
                </button>
                <button type="button" onClick={() => onRemove(m.id)} className="inline-flex h-8 items-center justify-center gap-1 rounded-md px-2 text-xs text-white/70 hover:bg-white/10">
                  <Trash2 className="w-3.5 h-3.5" /> Apagar
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      {missing.length > 0 && (
        <select aria-label="Acrescentar ponto" value="" onChange={(e) => e.target.value && onAdd(e.target.value)} className="rounded-md border border-white/15 bg-neutral-900 px-2 py-2 text-base md:text-xs text-white">
          <option value="">+ Acrescentar ponto…</option>
          {missing.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
        </select>
      )}
      <p className="text-[10px] leading-snug text-white/45">
        {POSTURE_DISCLAIMER} Câmera torta também inclina a linha: confira com o nível. Ao fechar a lista, só os pontos aceitos ficam na foto.
      </p>
    </aside>
  );
}
