/** Um quadro da apresentação: a foto inteira (sem corte) e o que se desenha sobre ela. */
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Loader2 } from "lucide-react";
import { useMediaUrl } from "@/lib/studentMedia";
import { toNormalized, type Pt } from "@/lib/photoAnnotations";
import { arrowHead, fitContain, type Shape, type ShapeTool } from "@/lib/presentation";
import { cn } from "@/lib/utils";

export interface Guides { vertical: boolean; horizontal: boolean }

/** Ponto sugerido, já com o número que aparece na lista. */
export interface PanelMarker { id: string; number: number; label: string; at: Pt; strong: boolean; accepted: boolean }

interface Props {
  photo?: string;
  alt: string;
  blurred: boolean;
  tool: ShapeTool;
  color: string;
  shapes: Shape[];
  guides: Guides;
  guideAt: Pt;
  markers?: PanelMarker[];
  onAdd: (shape: Omit<Shape, "id">) => void;
  onMoveGuide: (at: Pt) => void;
  onMoveMarker?: (id: string, at: Pt) => void;
}

const MIN_DRAG_PX = 6;

function ShapeMark({ shape, w, h }: { shape: Omit<Shape, "id">; w: number; h: number }) {
  const px = shape.points.map((p) => ({ x: p.x * w, y: p.y * h }));
  const a = px[0];
  const b = px[px.length - 1];
  // Contorno escuro por baixo: a marcação aparece em foto clara ou escura.
  const layers = [{ stroke: "rgba(0,0,0,0.65)", width: 6 }, { stroke: shape.color, width: 3 }];
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" data-shape={shape.tool}>
      {layers.map(({ stroke, width }) => {
        const common = { stroke, strokeWidth: width };
        if (shape.tool === "pen") {
          return <polyline key={width} points={px.map((p) => `${p.x},${p.y}`).join(" ")} {...common} />;
        }
        if (shape.tool === "circle") {
          return <ellipse key={width} cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} rx={Math.abs(b.x - a.x) / 2} ry={Math.abs(b.y - a.y) / 2} {...common} />;
        }
        const head = shape.tool === "arrow" ? arrowHead(a, b, 16) : null;
        return (
          <g key={width}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...common} />
            {head && <polyline points={`${head[0].x},${head[0].y} ${b.x},${b.y} ${head[1].x},${head[1].y}`} {...common} />}
          </g>
        );
      })}
    </g>
  );
}

function MarkerMark({ marker, w, h }: { marker: PanelMarker; w: number; h: number }) {
  const x = marker.at.x * w;
  const y = marker.at.y * h;
  const tone = marker.strong ? "#f87171" : "#fbbf24";
  const r = w < 160 ? 8 : 12; // foto pequena (celular): marca menor
  // O nome vai para o lado com mais espaço; sem espaço, vai sem o trecho entre
  // parênteses e, em último caso, fica só o número (a lista tem o nome).
  const toLeft = x > w - x;
  const room = toLeft ? x : w - x;
  const name = [marker.label, marker.label.replace(/\s*\(.*\)/, "")].find((t) => t.length * 7 + 17 <= room);
  return (
    <g data-testid="photo-marker" data-accepted={marker.accepted}>
      <circle cx={x} cy={y} r={r} fill={marker.accepted ? tone : "rgba(0,0,0,0.6)"} stroke={marker.accepted ? "#000" : tone} strokeWidth={2} strokeDasharray={marker.accepted ? undefined : "4 3"} />
      <text x={x} y={y + r / 3} textAnchor="middle" fontSize={r} fontWeight={700} fill={marker.accepted ? "#000" : "#fff"}>{marker.number}</text>
      {marker.accepted && name && (
        <text x={toLeft ? x - 17 : x + 17} y={y + 4} textAnchor={toLeft ? "end" : "start"} fontSize={12} fontWeight={700} fill="#fff" stroke="#000" strokeWidth={4} paintOrder="stroke">
          {name}
        </text>
      )}
      <circle data-marker={marker.id} cx={x} cy={y} r={r + 5} fill="transparent" className="cursor-move" />
    </g>
  );
}

export default function PresentationPanel({
  photo, alt, blurred, tool, color, shapes, guides, guideAt, markers = [], onAdd, onMoveGuide, onMoveMarker,
}: Props) {
  const url = useMediaUrl(photo);
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState<{ url: string; w: number; h: number } | null>(null);
  const [failed, setFailed] = useState("");
  const [draft, setDraft] = useState<Omit<Shape, "id"> | null>(null);
  // Gesto em andamento (um ponteiro por vez: a palma da mão não vira risco).
  const gesture = useRef<{ pointer: number; guide?: "vertical" | "horizontal"; marker?: string; shape?: Omit<Shape, "id"> } | null>(null);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setArea({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const box = natural && natural.url === url ? fitContain(area.w, area.h, natural.w, natural.h) : null;

  const pointAt = (e: ReactPointerEvent<Element>, svg: Element) => toNormalized(e.clientX, e.clientY, svg.getBoundingClientRect());

  function start(e: ReactPointerEvent<SVGSVGElement>) {
    if (gesture.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    const svg = e.currentTarget;
    svg.setPointerCapture?.(e.pointerId);
    const guide = (e.target as Element).getAttribute("data-guide") as "vertical" | "horizontal" | null;
    if (guide) {
      gesture.current = { pointer: e.pointerId, guide };
      return;
    }
    const marker = (e.target as Element).getAttribute("data-marker");
    if (marker) {
      gesture.current = { pointer: e.pointerId, marker };
      return;
    }
    const p = pointAt(e, svg);
    const shape = { tool, color, points: tool === "pen" ? [p] : [p, p] };
    gesture.current = { pointer: e.pointerId, shape };
    setDraft(shape);
  }

  function move(e: ReactPointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const p = pointAt(e, e.currentTarget);
    if (g.guide) {
      onMoveGuide(g.guide === "vertical" ? { ...guideAt, x: p.x } : { ...guideAt, y: p.y });
      return;
    }
    if (g.marker) {
      onMoveMarker?.(g.marker, p);
      return;
    }
    if (!g.shape) return;
    g.shape = { ...g.shape, points: g.shape.tool === "pen" ? [...g.shape.points, p] : [g.shape.points[0], p] };
    setDraft(g.shape);
  }

  function end(e: ReactPointerEvent<SVGSVGElement>, keep: boolean) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    setDraft(null);
    if (!keep || !g.shape || !box) return;
    const first = g.shape.points[0];
    const moved = g.shape.points.some((p) => Math.hypot((p.x - first.x) * box.w, (p.y - first.y) * box.h) >= MIN_DRAG_PX);
    if (moved) onAdd(g.shape);
  }

  return (
    <div ref={areaRef} className="relative flex-1 min-h-0 min-w-0 flex items-center justify-center overflow-hidden">
      {!photo ? (
        <p className="text-xs text-white/50 px-3 text-center">Sem foto deste ângulo neste envio.</p>
      ) : failed && failed === url ? (
        <p className="text-xs text-white/50 px-3 text-center">Não consegui abrir esta foto.</p>
      ) : !url ? (
        <Loader2 className="w-5 h-5 animate-spin text-white/50" />
      ) : (
        <div className="relative shrink-0" style={box ? { width: box.w, height: box.h } : { width: "100%", height: "100%" }}>
          <img
            src={url}
            alt={alt}
            draggable={false}
            onLoad={(e) => setNatural({ url, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            onError={() => setFailed(url)}
            className={cn("block w-full h-full object-contain select-none", blurred && "blur-xl")}
          />
          {box && (
            <svg
              data-testid="presentation-canvas"
              width={box.w}
              height={box.h}
              className="absolute inset-0 touch-none cursor-crosshair select-none"
              onPointerDown={start}
              onPointerMove={move}
              onPointerUp={(e) => end(e, true)}
              onPointerCancel={(e) => end(e, false)}
            >
              {guides.vertical && (
                <g>
                  <line x1={guideAt.x * box.w} y1={0} x2={guideAt.x * box.w} y2={box.h} stroke="rgba(0,0,0,0.6)" strokeWidth={4} />
                  <line x1={guideAt.x * box.w} y1={0} x2={guideAt.x * box.w} y2={box.h} stroke="#fff" strokeWidth={1.5} strokeDasharray="8 5" />
                  <circle cx={guideAt.x * box.w} cy={10} r={7} fill="#fff" stroke="#000" />
                  {/* Área de toque maior que a bolinha, sem cobrir a foto. */}
                  <circle data-guide="vertical" aria-label="Arrastar o prumo" cx={guideAt.x * box.w} cy={10} r={18} fill="transparent" className="cursor-ew-resize" />
                </g>
              )}
              {guides.horizontal && (
                <g>
                  <line x1={0} y1={guideAt.y * box.h} x2={box.w} y2={guideAt.y * box.h} stroke="rgba(0,0,0,0.6)" strokeWidth={4} />
                  <line x1={0} y1={guideAt.y * box.h} x2={box.w} y2={guideAt.y * box.h} stroke="#fff" strokeWidth={1.5} strokeDasharray="8 5" />
                  <circle cx={10} cy={guideAt.y * box.h} r={7} fill="#fff" stroke="#000" />
                  <circle data-guide="horizontal" aria-label="Arrastar o nível" cx={10} cy={guideAt.y * box.h} r={18} fill="transparent" className="cursor-ns-resize" />
                </g>
              )}
              {shapes.map((s) => <ShapeMark key={s.id} shape={s} w={box.w} h={box.h} />)}
              {draft && <ShapeMark shape={draft} w={box.w} h={box.h} />}
              {markers.map((m) => <MarkerMark key={m.id} marker={m} w={box.w} h={box.h} />)}
            </svg>
          )}
        </div>
      )}
    </div>
  );
}
