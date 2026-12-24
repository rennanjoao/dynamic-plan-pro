/**
 * Modo apresentação: tela cheia e limpa para gravar o feedback postural.
 * Só fotos, datas e o primeiro nome. Nada do que se desenha é salvo.
 * É um Dialog do Radix para funcionar por cima do check-in e da ficha.
 */
import { useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  ArrowUpRight, Circle, Eraser, Loader2, Maximize, Minimize, Minus, MoveHorizontal, MoveVertical, PenLine, Sparkles, Undo2, X,
} from "lucide-react";
import { usePostureSources } from "@/hooks/usePostureQuickChecks";
import { usePrivacyMode } from "@/components/coach/PrivacyMode";
import { resolveMediaUrls } from "@/lib/studentMedia";
import type { PhotoPose, Pt } from "@/lib/photoAnnotations";
import {
  POSES, POSE_NAME, firstName, hasPhotos, photoKey, pickSources, presetPanels, sourceKey, undoLast,
  type Panel, type Preset, type Shape, type ShapeMap, type ShapeTool,
} from "@/lib/presentation";
import { exitPresentationFullscreen, togglePresentationFullscreen } from "./fullscreen";
import PresentationPanel, { type Guides } from "./PresentationPanel";
import PostureReview from "./PostureReview";
import { usePostureMarkers } from "./usePostureMarkers";
import { cn } from "@/lib/utils";

export interface PhotoPresentationProps {
  onClose: () => void;
  studentId: string;
  studentName?: string | null;
  /** Envio que o treinador estava olhando ("kind:id"). Padrão: o mais recente. */
  currentKey?: string | null;
  /** Com quem comparar ("kind:id"). Padrão: o envio anterior. */
  previousKey?: string | null;
}

const TOOLS: Array<{ tool: ShapeTool; label: string; icon: typeof Minus }> = [
  { tool: "line", label: "Reta", icon: Minus },
  { tool: "arrow", label: "Seta", icon: ArrowUpRight },
  { tool: "circle", label: "Círculo", icon: Circle },
  { tool: "pen", label: "Livre", icon: PenLine },
];
const COLORS = [
  { value: "#FFE600", label: "Amarelo" },
  { value: "#00E5FF", label: "Azul" },
  { value: "#FF2D95", label: "Rosa" },
  { value: "#39FF14", label: "Verde" },
  { value: "#FFFFFF", label: "Branco" },
];
const PRESETS: Array<{ id: Preset; label: string }> = [
  { id: "atuais", label: "4 atuais" },
  { id: "anteriores", label: "4 anteriores" },
  { id: "comparar", label: "Antes × depois" },
];
const CENTER: Pt = { x: 0.5, y: 0.5 };

const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });
const btn = "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 h-10 text-xs font-semibold transition-colors disabled:opacity-35";
const idle = "text-white/80 hover:bg-white/10";
const active = "bg-white text-black";
const select = "min-w-0 rounded-md border border-white/15 bg-neutral-900 text-white text-base md:text-xs px-2 py-1.5";

export default function PhotoPresentation({
  onClose, studentId, studentName, currentKey, previousKey,
}: PhotoPresentationProps) {
  const { data, isLoading, isError } = usePostureSources(studentId);
  const { privacy } = usePrivacyMode();
  const sources = (data ?? []).filter(hasPhotos);

  const [chosen, setChosen] = useState<{ current?: string | null; previous?: string | null }>({ current: currentKey, previous: previousKey });
  const { current, previous } = pickSources(sources, chosen.current, chosen.previous);

  const [preset, setPreset] = useState<Preset | null>("atuais");
  const [pose, setPose] = useState<PhotoPose>("frente");
  // Quadros escolhidos à mão; enquanto há um preset, eles vêm dele.
  const [custom, setCustom] = useState<Panel[]>([]);
  const panels = preset ? presetPanels(preset, current, previous, pose) : custom;

  const [tool, setTool] = useState<ShapeTool>("line");
  const [color, setColor] = useState(COLORS[0].value);
  const [shapes, setShapes] = useState<ShapeMap>({});
  const [guides, setGuides] = useState<Guides>({ vertical: false, horizontal: false });
  const [guideAt, setGuideAt] = useState<Record<string, Pt>>({});
  const nextId = useRef(1);
  const visible = panels.map(photoKey);
  const hasDrawing = Object.values(shapes).some((s) => s.length > 0);
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);

  useEffect(() => {
    // Esconde os avisos do sistema enquanto a tela está sendo gravada.
    document.body.classList.add("presentation-open");
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.body.classList.remove("presentation-open");
      document.removeEventListener("fullscreenchange", onChange);
      exitPresentationFullscreen();
    };
  }, []);

  // Deixa as fotos do atual e do anterior prontas, para trocar sem esperar.
  const preload = sources
    .filter((s) => sourceKey(s) === current || sourceKey(s) === previous)
    .flatMap((s) => POSES.map((p) => s.photos[p]).filter(Boolean))
    .join("|");
  useEffect(() => {
    if (!preload) return;
    void resolveMediaUrls(preload.split("|")).then((urls) => urls.forEach((u) => { if (u) new Image().src = u; }));
  }, [preload]);

  const addShape = (key: string, shape: Omit<Shape, "id">) =>
    setShapes((map) => ({ ...map, [key]: [...(map[key] ?? []), { ...shape, id: nextId.current++ }] }));

  const editPanel = (index: number, patch: Partial<Panel>) => {
    setCustom(panels.map((p, i) => (i === index ? { ...p, ...patch } : p)));
    setPreset(null);
  };

  const setLayout = (count: 1 | 2 | 4) => {
    const base = panels.length ? panels : presetPanels("atuais", current, previous, pose);
    const extra = presetPanels("atuais", current, previous, pose).filter((p) => !base.some((b) => photoKey(b) === photoKey(p)));
    setCustom([...base, ...extra, ...presetPanels("anteriores", current, previous, pose)].slice(0, count));
    setPreset(null);
  };

  const [reviewing, setReviewing] = useState(false);
  const posture = usePostureMarkers((data ?? []).find((s) => sourceKey(s) === current), reviewing);
  const toggleReview = () => {
    if (!reviewing) setPreset("atuais"); // os pontos são das fotos atuais
    setReviewing((v) => !v);
  };
  // Lista aberta: sugestões e aceitos, com os números da lista.
  // Fechada (gravando): só os aceitos, numerados em sequência.
  const shown = posture.markers.filter((m) => reviewing || m.accepted);
  const markersFor = (key: string) =>
    shown
      .map((m, i) => ({ id: m.id, number: i + 1, label: m.label, at: m.at, strong: m.grade === "marked", accepted: m.accepted, photo: m.photo }))
      .filter((m) => m.photo === key);

  const title = privacy ? "Aluno" : firstName(studentName);

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          data-testid="photo-presentation"
          onInteractOutside={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
              e.preventDefault();
              setShapes((map) => undoLast(map, visible));
            }
          }}
          className="fixed inset-0 z-[200] flex flex-col bg-black text-white outline-none"
        >
          <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
            <DialogPrimitive.Title className="text-base font-bold mr-1">{title || "Apresentação"}</DialogPrimitive.Title>
            <nav aria-label="Atalhos" className="flex flex-wrap items-center gap-1">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={preset === p.id}
                  disabled={p.id !== "atuais" && !previous}
                  onClick={() => setPreset(p.id)}
                  className={cn(btn, "h-8", preset === p.id ? active : idle)}
                >
                  {p.label}
                </button>
              ))}
            </nav>
            {preset === "comparar" && (
              <div role="group" aria-label="Ângulo" className="flex flex-wrap items-center gap-1">
                {POSES.map((p) => (
                  <button key={p} type="button" aria-pressed={pose === p} onClick={() => setPose(p)} className={cn(btn, "h-8", pose === p ? active : idle)}>
                    {POSE_NAME[p]}
                  </button>
                ))}
              </div>
            )}
            {sources.length > 1 && (
              <label className={cn("flex items-center gap-1.5 text-[11px] text-white/60", reviewing && "hidden lg:flex")}>
                Anterior
                <select
                  aria-label="Envio anterior"
                  className={select}
                  value={previous}
                  onChange={(e) => {
                    setChosen({ current, previous: e.target.value });
                    if (!preset || preset === "atuais") setPreset("comparar");
                  }}
                >
                  {!previous && <option value="">—</option>}
                  {sources.filter((s) => sourceKey(s) !== current).map((s) => (
                    <option key={sourceKey(s)} value={sourceKey(s)}>{day(s.date)} · {s.kind === "anamnesis" ? "Anamnese" : "Check-in"}</option>
                  ))}
                </select>
              </label>
            )}
            <button type="button" aria-pressed={reviewing} disabled={sources.length === 0} onClick={toggleReview} className={cn(btn, "h-8 border border-white/20", reviewing ? active : idle)}>
              <Sparkles className="w-4 h-4" /> O que verificar
            </button>
            <div className="ml-auto flex items-center gap-1">
              <div role="group" aria-label="Quantidade de fotos" className="flex items-center gap-1">
                {([1, 2, 4] as const).map((n) => (
                  <button key={n} type="button" aria-label={`${n} foto${n > 1 ? "s" : ""}`} aria-pressed={panels.length === n} onClick={() => setLayout(n)} className={cn(btn, "h-8 w-8 px-0", panels.length === n ? "bg-white/20" : idle)}>
                    {n}
                  </button>
                ))}
              </div>
              <button type="button" aria-label={fullscreen ? "Sair da tela cheia" : "Tela cheia"} onClick={togglePresentationFullscreen} className={cn(btn, "h-8 w-8 px-0", idle)}>
                {fullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              </button>
              <button type="button" aria-label="Fechar apresentação" onClick={onClose} className={cn(btn, "h-8 w-8 px-0", idle)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
          <main className="flex-1 min-h-0 min-w-0 px-2">
            {isLoading ? (
              <div className="h-full flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-white/60" /></div>
            ) : sources.length === 0 ? (
              <p className="h-full flex items-center justify-center text-sm text-white/60">
                {isError ? "Não consegui carregar as fotos. Feche e tente de novo." : "Este aluno ainda não enviou fotos."}
              </p>
            ) : (
              <div className={cn("grid h-full gap-2 auto-rows-[minmax(0,1fr)]", panels.length === 1 ? "grid-cols-1" : panels.length === 2 ? "grid-cols-2" : "grid-cols-2 lg:grid-cols-4")}>
                {panels.map((panel, i) => {
                  const source = sources.find((s) => sourceKey(s) === panel.source);
                  const key = photoKey(panel);
                  return (
                    <section key={i} data-testid="presentation-panel" data-photo={key} className="flex min-h-0 min-w-0 flex-col gap-1">
                      {/* Celular com a lista aberta: os seletores dão lugar às fotos. */}
                      {reviewing && <p className="text-center text-[11px] text-white/60 sm:hidden">{POSE_NAME[panel.pose]}</p>}
                      <div className={cn("flex flex-col items-center justify-center gap-1 sm:flex-row", reviewing && "hidden sm:flex")}>
                        <select aria-label={`Data da foto ${i + 1}`} className={select} value={panel.source} onChange={(e) => editPanel(i, { source: e.target.value })}>
                          {sources.map((s) => (
                            <option key={sourceKey(s)} value={sourceKey(s)}>{day(s.date)}{s.kind === "anamnesis" ? " · início" : ""}</option>
                          ))}
                        </select>
                        <select aria-label={`Ângulo da foto ${i + 1}`} className={select} value={panel.pose} onChange={(e) => editPanel(i, { pose: e.target.value as PhotoPose })}>
                          {POSES.map((p) => <option key={p} value={p}>{POSE_NAME[p]}</option>)}
                        </select>
                      </div>
                      <PresentationPanel
                        key={key}
                        photo={source?.photos[panel.pose]}
                        alt={`${POSE_NAME[panel.pose]}${source ? ` · ${day(source.date)}` : ""}`}
                        blurred={privacy}
                        tool={tool}
                        color={color}
                        shapes={shapes[key] ?? []}
                        guides={guides}
                        guideAt={guideAt[key] ?? CENTER}
                        markers={markersFor(key)}
                        onMoveMarker={posture.move}
                        onAdd={(s) => addShape(key, s)}
                        onMoveGuide={(at) => setGuideAt((m) => ({ ...m, [key]: at }))}
                      />
                    </section>
                  );
                })}
              </div>
            )}
          </main>
          {reviewing && (
            <PostureReview
              markers={posture.markers}
              searching={posture.searching}
              detectorFailed={posture.detectorFailed}
              notFound={posture.notFound}
              canAskAi={posture.canAskAi}
              askingAi={posture.askingAi}
              onAskAi={posture.askAi}
              onAccept={posture.accept}
              onRemove={posture.remove}
              onAdd={posture.add}
              onClose={() => setReviewing(false)}
            />
          )}
          </div>

          <footer role="toolbar" aria-label="Desenho" className={cn("flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-2 py-2", reviewing && "hidden lg:flex")}>
            <div className="flex items-center gap-1">
              {TOOLS.map(({ tool: t, label, icon: Icon }) => (
                <button key={t} type="button" aria-label={label} aria-pressed={tool === t} onClick={() => setTool(t)} className={cn(btn, tool === t ? active : idle)}>
                  <Icon className="w-4 h-4" /> <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Prumo" aria-pressed={guides.vertical} onClick={() => setGuides((g) => ({ ...g, vertical: !g.vertical }))} className={cn(btn, guides.vertical ? active : idle)}>
                <MoveVertical className="w-4 h-4" /> <span className="hidden sm:inline">Prumo</span>
              </button>
              <button type="button" aria-label="Nível" aria-pressed={guides.horizontal} onClick={() => setGuides((g) => ({ ...g, horizontal: !g.horizontal }))} className={cn(btn, guides.horizontal ? active : idle)}>
                <MoveHorizontal className="w-4 h-4" /> <span className="hidden sm:inline">Nível</span>
              </button>
            </div>
            <div role="group" aria-label="Cor" className="flex items-center gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-label={c.label}
                  aria-pressed={color === c.value}
                  onClick={() => setColor(c.value)}
                  className={cn("h-7 w-7 rounded-full border-2 transition-transform", color === c.value ? "border-white scale-110" : "border-white/20")}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Desfazer" disabled={!visible.some((k) => shapes[k]?.length)} onClick={() => setShapes((map) => undoLast(map, visible))} className={cn(btn, idle)}>
                <Undo2 className="w-4 h-4" /> <span className="hidden sm:inline">Desfazer</span>
              </button>
              <button type="button" aria-label="Limpar desenhos" disabled={!hasDrawing} onClick={() => setShapes({})} className={cn(btn, idle)}>
                <Eraser className="w-4 h-4" /> <span className="hidden sm:inline">Limpar</span>
              </button>
            </div>
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
