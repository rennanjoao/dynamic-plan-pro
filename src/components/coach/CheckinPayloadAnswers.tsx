/**
 * CheckinPayloadAnswers.tsx
 * Renderiza respostas do payload de um check-in (humor, dieta, treino, sono, etc.)
 * agrupadas pelas seções declarativas de CHECKIN_SECTIONS.
 * Compartilhado entre CoachDashboard e EvolutionComparison.
 *
 * Fotos: por padrão ficam ocultas (EvolutionComparison tem galeria própria).
 * Passe `showPhotos` para renderizar um grid 2x2 no topo com lightbox.
 */
import { useState } from "react";
import { CHECKIN_SECTIONS } from "@/lib/checkInSchema";
import { FileText, ExternalLink } from "lucide-react";
import { PrivateImg } from "@/components/coach/PrivacyMode";
import { openMedia } from "@/lib/studentMedia";

const IGNORED = new Set(["metrics_raw", "fotos", "_updated", "exames"]);

const POSE_KEYS = ["frente", "lateral_dir", "lateral_esq", "costas"] as const;
const POSE_LABEL: Record<string, string> = {
  frente: "Frente", lateral_dir: "Lado Dir.", lateral_esq: "Lado Esq.", costas: "Costas",
};

function pickPhoto(
  fotos: Record<string, string>,
  pose: string,
  photoUrl?: string | null,
): string | null {
  if (pose === "frente") {
    return fotos.frente || fotos.front || photoUrl || null;
  }
  return fotos[pose] || null;
}

export default function CheckinPayloadAnswers({
  payload,
  showPhotos = false,
  highlight,
}: {
  payload: Record<string, unknown> | null | undefined;
  showPhotos?: boolean;
  /** Chave da resposta a destacar (toque num ponto do topo do check-in). */
  highlight?: string | null;
}) {
  const [lightbox, setLightbox] = useState<string | null>(null);
  if (!payload) return null;

  const fotos = ((payload as Record<string, unknown>).fotos as Record<string, string> | undefined) || {};
  const photoUrl = (payload as Record<string, unknown>).photo_url as string | undefined;
  const photoEntries = showPhotos
    ? POSE_KEYS.map((k) => ({ key: k, url: pickPhoto(fotos, k, photoUrl) })).filter((e) => !!e.url)
    : [];

  const exames = ((payload as Record<string, unknown>).exames as Array<{
    url: string; nome?: string; tamanho_kb?: number; enviado_em?: string;
  }> | undefined) || [];

  // Marcado pela aluna em cada refeição durante a quinzena.
  const meals = Array.isArray(payload.refeicoes_dificuldade) ? (payload.refeicoes_dificuldade as string[]) : [];

  const sections = CHECKIN_SECTIONS.map((sec) => {
    const filled = sec.fields
      .filter((f) => !IGNORED.has(f.key))
      .map((f) => ({ key: f.key, label: f.label, value: (payload as Record<string, unknown>)[f.key] }))
      .filter(({ value }) => value !== undefined && value !== null && value !== "");
    return { title: sec.title, filled };
  }).filter((s) => s.filled.length > 0);
  if (sections.length === 0 && photoEntries.length === 0 && exames.length === 0 && meals.length === 0) return null;
  return (
    <div className="space-y-3 border-t border-border pt-3">
      {photoEntries.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase text-primary mb-1">Fotos</p>
          <div className="grid grid-cols-2 gap-2">
            {photoEntries.map(({ key, url }) => (
              <button
                key={key}
                type="button"
                onClick={() => setLightbox(url!)}
                className="rounded-lg overflow-hidden border border-border bg-black/40 aspect-[3/4] relative group"
              >
                <PrivateImg src={url!} alt={POSE_LABEL[key]} className="w-full h-full object-cover" loading="lazy" />
                <span className="absolute bottom-0 left-0 right-0 text-[10px] bg-black/60 text-white py-0.5 text-center">
                  {POSE_LABEL[key]}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {exames.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase text-primary mb-1">Exames</p>
          <div className="flex flex-wrap gap-1.5">
            {exames.map((ex, i) => (
              <button
                key={i}
                type="button"
                onClick={() => openMedia(ex.url)}
                className="inline-flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-full border border-border bg-muted/40 hover:bg-muted/70 hover:border-primary/50 transition-colors"
              >
                <FileText className="w-3 h-3 text-primary" />
                <span className="max-w-[180px] truncate">{ex.nome || `Exame ${i + 1}`}</span>
                {typeof ex.tamanho_kb === "number" && (
                  <span className="text-muted-foreground">({ex.tamanho_kb}KB)</span>
                )}
                <ExternalLink className="w-2.5 h-2.5 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>
      )}
      {meals.length > 0 && (
        <div
          data-field="refeicoes_dificuldade"
          className={`rounded ${highlight === "refeicoes_dificuldade" ? "bg-primary/15 ring-1 ring-primary/50 px-1" : ""}`}
        >
          <p className="text-[10px] font-bold uppercase text-primary mb-1">Dificuldade por refeição</p>
          <ul className="list-disc pl-4 text-xs space-y-0.5">
            {meals.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>
      )}
      {sections.map((sec) => (
        <div key={sec.title}>
          <p className="text-[10px] font-bold uppercase text-primary mb-1">{sec.title}</p>
          <div className="space-y-1">
            {sec.filled.map(({ key, label, value }) => (
              <div
                key={label}
                data-field={key}
                className={`flex justify-between gap-3 text-xs py-0.5 rounded ${highlight === key ? "bg-primary/15 ring-1 ring-primary/50 px-1" : ""}`}
              >
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium text-right max-w-[60%] whitespace-pre-wrap">
                  {typeof value === "object" ? JSON.stringify(value) : String(value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
      {lightbox && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setLightbox(null)}
        >
          <PrivateImg src={lightbox} alt="Foto" className="max-w-full max-h-full object-contain" />
        </div>
      )}
    </div>
  );
}