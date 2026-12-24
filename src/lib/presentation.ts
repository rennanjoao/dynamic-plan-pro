/**
 * Regras puras do "Modo apresentação" (tela cheia para gravar o feedback).
 * Nada aqui é salvo: desenhos e linhas guia vivem só enquanto a tela está aberta.
 * Coordenadas normalizadas (0–1) sobre a imagem, como na marcação postural.
 */
import type { PhotoPose, Pt } from "@/lib/photoAnnotations";

export const POSES: PhotoPose[] = ["frente", "costas", "lateral_dir", "lateral_esq"];
export const POSE_NAME: Record<PhotoPose, string> = {
  frente: "Frente", costas: "Costas", lateral_dir: "Lado direito", lateral_esq: "Lado esquerdo",
};

export interface PresentationSource {
  kind: "anamnesis" | "checkin";
  id: string;
  date: string;
  photos: Record<string, string>;
}

export interface Panel { source: string; pose: PhotoPose }
export type Preset = "atuais" | "anteriores" | "comparar";

export type ShapeTool = "line" | "arrow" | "circle" | "pen";
export interface Shape { id: number; tool: ShapeTool; color: string; points: Pt[] }
export type ShapeMap = Record<string, Shape[]>;

export const sourceKey = (s: { kind: string; id: string }) => `${s.kind}:${s.id}`;
export const photoKey = (p: Panel) => `${p.source}/${p.pose}`;

export const hasPhotos = (s: PresentationSource) => POSES.some((p) => !!s.photos[p]);

/** "Maria Clara Souza" → "Maria". Na gravação só o primeiro nome aparece. */
export const firstName = (name?: string | null) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/**
 * Envio "atual" e envio "anterior". A lista vem do mais recente para o mais
 * antigo (a anamnese por último), então o anterior é o próximo da lista.
 */
export function pickSources(
  sources: PresentationSource[], currentKey?: string | null, previousKey?: string | null,
): { current: string; previous: string } {
  const list = sources.filter(hasPhotos).map(sourceKey);
  const current = currentKey && list.includes(currentKey) ? currentKey : list[0] ?? "";
  const previous = previousKey && previousKey !== current && list.includes(previousKey)
    ? previousKey
    : list[list.indexOf(current) + 1] ?? "";
  return { current, previous };
}

export function presetPanels(preset: Preset, current: string, previous: string, pose: PhotoPose): Panel[] {
  if (preset === "comparar") {
    return [{ source: previous || current, pose }, { source: current, pose }];
  }
  const source = preset === "anteriores" ? previous || current : current;
  return POSES.map((p) => ({ source, pose: p }));
}

/** Maior retângulo com a proporção da foto que cabe na área (sem cortar cabeça nem pés). */
export function fitContain(areaW: number, areaH: number, naturalW: number, naturalH: number): { w: number; h: number } | null {
  if (!(areaW > 0 && areaH > 0 && naturalW > 0 && naturalH > 0)) return null;
  const scale = Math.min(areaW / naturalW, areaH / naturalH);
  return { w: naturalW * scale, h: naturalH * scale };
}

/** Desfaz o desenho mais recente entre as fotos que estão na tela. */
export function undoLast(map: ShapeMap, visible: string[]): ShapeMap {
  let target = "";
  let newest = -1;
  for (const key of visible) {
    const last = map[key]?.[map[key].length - 1];
    if (last && last.id > newest) { newest = last.id; target = key; }
  }
  return target ? { ...map, [target]: map[target].slice(0, -1) } : map;
}

/** As duas pontas da seta, em pixels. */
export function arrowHead(a: Pt, b: Pt, size: number): [Pt, Pt] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const wing = (offset: number) => ({ x: b.x - size * Math.cos(angle + offset), y: b.y - size * Math.sin(angle + offset) });
  return [wing(Math.PI / 7), wing(-Math.PI / 7)];
}
