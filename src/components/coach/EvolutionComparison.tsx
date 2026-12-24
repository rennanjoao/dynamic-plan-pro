import { lazyWithRetry } from "@/lib/lazyWithRetry";
/**
 * EvolutionComparison.tsx
 * Comparação completa de evolução do aluno para o coach:
 * - Selectores LEFT/RIGHT para escolher quaisquer 2 pontos (Anamnese + Check-ins).
 * - Regra padrão: RIGHT = check-in mais recente; LEFT = check-in anterior (ou Anamnese se só houver 1).
 * - Compara fotos (4 poses), métricas com delta, e feedback do coach.
 * - [ATUALIZADO] Remoção da galeria e adição de Lightbox (Zoom dinâmico).
 * - Botão para abrir Anamnese exclusiva (com export PDF).
 */
import { useEffect, useMemo, useState, lazy, Suspense } from "react";
import { sb } from "@/integrations/supabase/untyped";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, TrendingDown, TrendingUp, Minus, FileText, ArrowLeft, ZoomIn } from "lucide-react";
import { CHECKIN_METRICS, colorForDelta, weightPolarityForGoal } from "@/lib/checkInSchema";
import { estimateBF } from "@/lib/bfEstimate";
import CheckinPayloadAnswers from "@/components/coach/CheckinPayloadAnswers";
import { PrivateImg } from "@/components/coach/PrivacyMode";
import { formatDatePtBR } from "@/lib/formatDate";
import { PenLine, AlertTriangle, MonitorPlay } from "lucide-react";
import { enterPresentationFullscreen } from "@/components/coach/presentation/fullscreen";
import { PhotoAnnotationEditor, AnnotationOverlay, type AnnotationTarget } from "@/components/coach/PhotoAnnotationEditor";
import { usePhotoAnnotations, annotationKey } from "@/hooks/usePhotoAnnotations";
import { DEGREE_LABEL, extractReportedAttention, resolveCheckinPhotos, type PhotoPose, type ReportedAttention } from "@/lib/photoAnnotations";

const sourceOf = (p: { id: string; kind: "anamnese" | "checkin" }) => ({
  kind: p.kind === "anamnese" ? ("anamnesis" as const) : ("checkin" as const),
  id: p.id.replace(/^(anam|ci)-/, ""),
});

const presentationKey = (p: { id: string; kind: "anamnese" | "checkin" }) => {
  const s = sourceOf(p);
  return `${s.kind}:${s.id}`;
};

const POSE_KEYS = ["frente", "lateral_dir", "lateral_esq", "costas"] as const;
const POSE_LABEL: Record<string, string> = {
  frente: "Frente", lateral_dir: "Lado Dir.", lateral_esq: "Lado Esq.", costas: "Costas",
};

const EXTRA_METRICS = [
  { key: "body_fat", label: "% Gordura", unit: "%" },
] as const;
const ALL_METRICS = [...CHECKIN_METRICS, ...EXTRA_METRICS];

interface Timepoint {
  id: string;
  kind: "anamnese" | "checkin";
  date: string;
  label: string;
  metrics: Record<string, number | undefined>;
  fotos: Record<string, string>;
  feedback: string | null;
  payload: Record<string, unknown> | null;
}

function fmt(iso: string) {
  return formatDatePtBR(iso);
}

const AnamnesisViewerLazy = lazyWithRetry(() => import("@/components/anamnesis/AnamnesisViewer"));
const PhotoPresentationLazy = lazyWithRetry(() => import("@/components/coach/presentation/PhotoPresentation"));

export default function EvolutionComparison({
  studentId, studentName, goal,
}: { studentId: string; studentName: string; goal?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [points, setPoints] = useState<Timepoint[]>([]);
  const [leftId, setLeftId] = useState<string>("");
  const [rightId, setRightId] = useState<string>("");
  const [anamneseOnly, setAnamneseOnly] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [feedbackOnlyId, setFeedbackOnlyId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ target: AnnotationTarget; siblings: AnnotationTarget[]; mode: "view" | "edit" } | null>(null);
  const [naturalSizes, setNaturalSizes] = useState<Record<string, { w: number; h: number }>>({});
  const [attention, setAttention] = useState<ReportedAttention[]>([]);
  const { data: annotations } = usePhotoAnnotations(studentId);
  const [activePoseFilter, setActivePoseFilter] = useState<typeof POSE_KEYS[number] | null>(null);
  const [photoAnalysis, setPhotoAnalysis] = useState<{
    tags: { gordura_visual?: string; definicao?: string; volume_muscular?: string; simetria?: string };
    reliability: number | null;
  } | null>(null);

  useEffect(() => {
    const rightPoint = points.find((p) => p.id === rightId);
    if (!rightPoint || rightPoint.kind !== "checkin") {
      setPhotoAnalysis(null);
      return;
    }
    const checkInId = rightPoint.id.replace(/^ci-/, "");
    let cancelled = false;
    (async () => {
      const { data } = await sb
        .from("checkin_photo_analysis")
        .select("tags, reliability")
        .eq("check_in_id", checkInId)
        .maybeSingle();
      if (cancelled) return;
      setPhotoAnalysis(data ? { tags: data.tags || {}, reliability: data.reliability ?? null } : null);
    })();
    return () => { cancelled = true; };
  }, [rightId, points]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: anam }, { data: cis }] = await Promise.all([
        sb.from("anamnesis").select("id, submitted_at, baseline_metrics, payload")
          .eq("student_id", studentId).order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
        sb.from("check_ins").select("id, submitted_at, current_metrics, payload, coach_feedback, photo_url")
          .eq("student_id", studentId).order("submitted_at", { ascending: false }),
      ]);

      const list: Timepoint[] = [];

      const anamPayload = (anam?.payload || {}) as Record<string, unknown>;
      // O campo salvo na anamnese é "gender" (en-US: "F"/"M"). Mantemos os
      // fallbacks "genero"/"sexo" apenas por compatibilidade com payloads antigos.
      const genero = ((anamPayload.gender as string) || (anamPayload.genero as string) || (anamPayload.sexo as string) || "M");
      const baselineAltura = (anam?.baseline_metrics?.altura as number | undefined) ?? (anamPayload.altura as number | undefined);

      if (anam) {
        const payload = (anam.payload || {}) as Record<string, unknown>;
        const fotos = (payload.fotos as Record<string, string>) || {};
        const metrics = { ...(anam.baseline_metrics || {}) } as Record<string, number | undefined>;
        const bf = estimateBF({
          altura: metrics.altura ?? baselineAltura,
          cintura: metrics.cintura,
          pescoco: metrics.pescoco,
          quadril: metrics.quadril,
          genero,
        });
        if (bf.value != null) metrics.body_fat = bf.value;
        list.push({
          id: `anam-${anam.id}`,
          kind: "anamnese",
          date: anam.submitted_at,
          label: `Anamnese · ${fmt(anam.submitted_at)}`,
          metrics, fotos, feedback: null, payload: payload,
        });
      }

      (cis || []).forEach((c: any, idx: number) => {
        const payload = (c.payload || {}) as Record<string, unknown>;
        const fotos = resolveCheckinPhotos(payload, c.photo_url);
        const metrics = { ...(c.current_metrics || {}) } as Record<string, number | undefined>;
        const bf = estimateBF({
          altura: metrics.altura ?? baselineAltura,
          cintura: metrics.cintura,
          pescoco: metrics.pescoco,
          quadril: metrics.quadril,
          genero,
        });
        if (bf.value != null) metrics.body_fat = bf.value;
        list.push({
          id: `ci-${c.id}`,
          kind: "checkin",
          date: c.submitted_at,
          // "Check-in N", não "Feedback": feedback é o texto do coach, não o envio da aluna.
          label: `Check-in ${cis.length - idx}${idx === 0 ? " (último)" : ""} · ${fmt(c.submitted_at)}`,
          metrics, fotos, feedback: c.coach_feedback, payload: payload,
        });
      });

      // Order: most recent first, anamnese last (it's baseline)
      list.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "checkin" ? -1 : 1;
        return new Date(b.date).getTime() - new Date(a.date).getTime();
      });

      setPoints(list);
      setAttention(extractReportedAttention(anam ? { submitted_at: anam.submitted_at, payload: anam.payload } : null, (cis || []).map((c: { submitted_at: string; payload: Record<string, unknown> | null }) => ({ submitted_at: c.submitted_at, payload: c.payload }))));

      // Defaults: RIGHT = latest checkin; LEFT = previous checkin or anamnese
      const checkins = list.filter((p) => p.kind === "checkin");
      const anamnese = list.find((p) => p.kind === "anamnese");
      const right = checkins[0] || anamnese;
      const left = checkins[1] || anamnese || checkins[0];
      setRightId(right?.id ?? "");
      setLeftId(left?.id && left.id !== right?.id ? left.id : (anamnese?.id ?? checkins[1]?.id ?? ""));

      setLoading(false);
    })();
  }, [studentId]);

  const left = useMemo(() => points.find((p) => p.id === leftId), [points, leftId]);

  const makeTarget = (point: Timepoint, pose: PhotoPose): AnnotationTarget | null => {
    const photo = point.fotos[pose];
    if (!photo) return null;
    const src = sourceOf(point);
    return {
      studentId, sourceKind: src.kind, sourceId: src.id, pose, photo, date: point.date,
      title: `${point.kind === "anamnese" ? "Anamnese" : "Check-in"} · ${fmt(point.date)} · ${POSE_LABEL[pose]}`,
      existing: annotations?.get(annotationKey(src.kind, src.id, pose)) ?? null,
    };
  };
  const allTargets = points.flatMap((p) => POSE_KEYS.map((k) => makeTarget(p, k)).filter((t): t is AnnotationTarget => !!t));
  const openViewer = (point: Timepoint, pose: PhotoPose, mode: "view" | "edit", pair: Timepoint[]) => {
    const target = makeTarget(point, pose);
    if (!target) return;
    const siblings = pair.map((p) => makeTarget(p, pose)).filter((t): t is AnnotationTarget => !!t);
    setViewer({ target, siblings, mode });
  };
  const viewerSiblings = viewer ? viewer.siblings.map((s) => allTargets.find((t) => t.sourceId === s.sourceId && t.pose === s.pose && t.sourceKind === s.sourceKind) ?? s) : [];
  const viewerEl = (
    <PhotoAnnotationEditor target={viewer?.target ?? null} initialMode={viewer?.mode} siblings={viewerSiblings} candidates={allTargets} onClose={() => setViewer(null)} />
  );
  const right = useMemo(() => points.find((p) => p.id === rightId), [points, rightId]);

  if (loading) {
    return <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;
  }

  if (anamneseOnly) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => setAnamneseOnly(false)} className="h-8 text-xs">
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Voltar para comparação
        </Button>
        <Suspense fallback={<div className="py-12 text-center"><Loader2 className="w-5 h-5 animate-spin text-primary mx-auto" /></div>}>
          <AnamnesisViewerLazy studentId={studentId} studentName={studentName} />
        </Suspense>
      </div>
    );
  }

  // Modo "ver feedback completo"
  if (feedbackOnlyId) {
    const fb = points.find((p) => p.id === feedbackOnlyId && p.kind === "checkin");
    const checkins = points.filter((p) => p.kind === "checkin");
    if (!fb) {
      setFeedbackOnlyId(null);
      return null;
    }
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setFeedbackOnlyId(null)} className="h-8 text-xs">
            <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Voltar para comparação
          </Button>
          <div className="ml-auto min-w-[220px]">
            <Select value={feedbackOnlyId} onValueChange={setFeedbackOnlyId}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {checkins.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card className="p-4 space-y-3">
          <p className="text-xs text-muted-foreground">{fb.label}</p>

          {Object.keys(fb.fotos).length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {POSE_KEYS.map((k) => fb.fotos[k] ? (
                <div key={k} className="aspect-[3/4] rounded-md overflow-hidden border border-border/50 cursor-zoom-in"
                     onClick={() => openViewer(fb, k, "view", [fb])}>
                  <PrivateImg src={fb.fotos[k]} alt={POSE_LABEL[k]} className="w-full h-full object-cover" />
                </div>
              ) : null)}
            </div>
          )}

          <div className="border-t border-border pt-3 space-y-1">
            {ALL_METRICS.map((m) => {
              const v = toNum(fb.metrics[m.key]);
              return (
                <div key={m.key} className="flex justify-between text-xs py-0.5">
                  <span className="text-muted-foreground">{m.label}</span>
                  <span className="font-medium">{v != null ? `${v} ${m.unit}` : "—"}</span>
                </div>
              );
            })}
          </div>

          <CheckinPayloadAnswers payload={fb.payload} />

          {fb.feedback && (
            <div className="border-t border-border pt-3">
              <p className="text-[10px] font-bold uppercase text-primary mb-1">Orientação Técnica</p>
              <p className="text-xs whitespace-pre-wrap text-foreground/85">{fb.feedback}</p>
            </div>
          )}
        </Card>

        {viewerEl}
      </div>
    );
  }

  if (points.length === 0) {
    return (
      <Card className="p-6 text-center text-sm text-muted-foreground">
        Sem anamnese ou check-ins registrados.
      </Card>
    );
  }

  if (!left || !right) {
    return (
      <Card className="p-6 text-center text-sm text-muted-foreground">
        Selecione dois períodos para comparar.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controles topo */}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="h-8 text-xs" onClick={() => { enterPresentationFullscreen(); setPresenting(true); }}>
          <MonitorPlay className="w-3.5 h-3.5 mr-1.5" /> Apresentar em tela cheia
        </Button>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setAnamneseOnly(true)}>
          <FileText className="w-3.5 h-3.5 mr-1.5" /> Ver Anamnese Completa
        </Button>
        {points.some((p) => p.kind === "checkin") && (
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => {
              const latest = points.find((p) => p.kind === "checkin");
              if (latest) setFeedbackOnlyId(latest.id);
            }}
          >
            <FileText className="w-3.5 h-3.5 mr-1.5" /> Ver check-in completo
          </Button>
        )}
      </div>

      {/* Seletores de comparação */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Comparar com</p>
          <Select value={leftId} onValueChange={setLeftId}>
            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {points.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-xs">{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Atual / Referência</p>
          <Select value={rightId} onValueChange={setRightId}>
            <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {points.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-xs">{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {attention.length > 0 && (
        <Card className="p-3 border-border/60">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1 mb-1.5">
            <AlertTriangle className="w-3 h-3 text-primary" /> Relatado pela aluna — conferir
          </p>
          <ul className="space-y-1">
            {attention.map((a, i) => (
              <li key={i} className="text-[11px] leading-snug">
                <span className="text-muted-foreground">{a.origin} · {fmt(a.date)} · {a.question}:</span>{" "}
                <span className="text-foreground">{a.answer}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            <p className="text-[10px] text-muted-foreground">Sintoma relatado ≠ observação visual. Se houver dor, considerar encaminhamento a profissional de saúde.</p>
            <Button variant="ghost" size="sm" className="h-7 text-[10px] ml-auto" onClick={() => setAnamneseOnly(true)}>Abrir anamnese</Button>
          </div>
        </Card>
      )}

      {/* Fotos por pose — cada linha = 1 pose, cada coluna = 1 ponto */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <ZoomIn className="w-3 h-3" /> Clique para ampliar
          </p>
          <div className="flex flex-wrap gap-1 ml-auto">
            <button
              type="button"
              onClick={() => setActivePoseFilter(null)}
              className={`text-[10px] px-2 py-1 rounded border transition-colors ${activePoseFilter === null ? "bg-primary text-primary-foreground border-primary" : "border-border/50 text-muted-foreground hover:border-primary hover:text-primary"}`}
            >
              Todas
            </button>
            {POSE_KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setActivePoseFilter(activePoseFilter === k ? null : k)}
                className={`text-[10px] px-2 py-1 rounded border transition-colors ${activePoseFilter === k ? "bg-primary text-primary-foreground border-primary" : "border-border/50 text-muted-foreground hover:border-primary hover:text-primary"}`}
              >
                {POSE_LABEL[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          {POSE_KEYS.filter((k) => activePoseFilter === null || activePoseFilter === k).map((k) => (
            <div key={k}>
              <p className="text-[10px] uppercase tracking-wider text-primary font-bold mb-1.5">{POSE_LABEL[k]}</p>
              <div className="grid grid-cols-2 gap-2">
                {[left, right].map((point, pi) => (
                  <div key={pi} className="space-y-1">
                    <p className="text-[9px] text-center text-muted-foreground">{point.label}</p>
                    {(() => {
                      const src = sourceOf(point);
                      const ann = annotations?.get(annotationKey(src.kind, src.id, k as PhotoPose)) ?? null;
                      const photo = point.fotos[k];
                      return (
                        <>
                          <div
                            className="relative aspect-[3/4] rounded-md border border-border/50 overflow-hidden bg-muted/20 flex items-center justify-center cursor-zoom-in"
                            onClick={() => photo && openViewer(point, k as PhotoPose, "view", [left, right])}
                          >
                            {photo ? (
                              <>
                                <PrivateImg src={photo} alt={POSE_LABEL[k]} className="w-full h-full object-cover"
                                  onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth) setNaturalSizes((m) => m[photo] ? m : { ...m, [photo]: { w: i.naturalWidth, h: i.naturalHeight } }); }} />
                                <AnnotationOverlay lines={ann?.annotations ?? []} natural={naturalSizes[photo] ?? null} />
                              </>
                            ) : (
                              <span className="text-[9px] text-muted-foreground px-1 text-center">Sem foto nesta pose</span>
                            )}
                          </div>
                          {photo && (
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[9px] text-muted-foreground truncate" title={ann?.coach_note ?? undefined}>
                                {ann ? DEGREE_LABEL[ann.visual_degree] : "Sem anotação"}
                              </span>
                              <button type="button" className="text-[10px] inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border/50 text-muted-foreground hover:text-primary hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                onClick={() => openViewer(point, k as PhotoPose, "edit", [left, right])}>
                                <PenLine className="w-3 h-3" /> {ann ? "Editar" : "Anotar foto"}
                              </button>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {right.kind === "checkin" && photoAnalysis &&
        [photoAnalysis.tags.gordura_visual, photoAnalysis.tags.definicao, photoAnalysis.tags.volume_muscular, photoAnalysis.tags.simetria]
          .some((v) => typeof v === "string" && v.trim()) && (
        <Card className="p-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] uppercase tracking-wider text-primary font-bold">Análise visual (IA)</p>
            <p className="text-[10px] text-muted-foreground">
              confiabilidade da comparação: {photoAnalysis.reliability != null ? `${Math.round(photoAnalysis.reliability * 100)}%` : "—"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {([
              ["Gordura visual", photoAnalysis.tags.gordura_visual],
              ["Definição", photoAnalysis.tags.definicao],
              ["Volume muscular", photoAnalysis.tags.volume_muscular],
              ["Simetria", photoAnalysis.tags.simetria],
            ] as const).map(([label, value]) => value ? (
              <span key={label} className="text-[11px] px-2 py-1 rounded-md border border-border/60 bg-muted/30">
                <span className="text-muted-foreground">{label}:</span>{" "}
                <span className="text-foreground font-medium">{value}</span>
              </span>
            ) : null)}
          </div>
        </Card>
      )}

      {/* Métricas */}
      <Card className="p-4">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Medidas</p>
        <div className="space-y-1">
          {ALL_METRICS.map((m) => {
            const a = toNum(left.metrics[m.key]);
            const b = toNum(right.metrics[m.key]);
            const hasBoth = a != null && b != null;
            const d = hasBoth ? (b as number) - (a as number) : null;
            const Icon = d == null ? Minus : Math.abs(d) < 0.05 ? Minus : d < 0 ? TrendingDown : TrendingUp;
            const color = colorForDelta(d, m.key === "peso" ? weightPolarityForGoal(goal) : undefined);
            return (
              <div key={m.key} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-3 py-1.5 border-b border-border/40 last:border-0">
                <span className="text-xs text-muted-foreground">{m.label}</span>
                <span className="text-xs tabular-nums text-foreground/70 w-20 text-right">{a != null ? `${a} ${m.unit}` : "—"}</span>
                <span className="text-sm font-semibold tabular-nums w-20 text-right">{b != null ? `${b} ${m.unit}` : "—"}</span>
                <span className={`flex items-center gap-1 text-xs font-semibold w-16 justify-end ${color}`}>
                  <Icon className="w-3 h-3" />
                  {d == null ? "—" : `${d > 0 ? "+" : ""}${d.toFixed(1)}`}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Feedback texts */}
      {(left.feedback || right.feedback) && (
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-3 text-xs">
            <p className="text-[10px] uppercase font-bold text-primary mb-1">{left.kind === "anamnese" ? "Anamnese" : `Sua resposta · ${left.label.split(" · ")[0]}`}</p>
            <p className="whitespace-pre-wrap text-foreground/85">{left.feedback || (left.kind === "anamnese" ? "—" : "—")}</p>
          </Card>
          <Card className="p-3 text-xs">
            <p className="text-[10px] uppercase font-bold text-primary mb-1">{right.kind === "anamnese" ? "Anamnese" : `Sua resposta · ${right.label.split(" · ")[0]}`}</p>
            <p className="whitespace-pre-wrap text-foreground/85">{right.feedback || "—"}</p>
          </Card>
        </div>
      )}

      {viewerEl}

      {presenting && (
        <Suspense fallback={null}>
          <PhotoPresentationLazy
            onClose={() => setPresenting(false)}
            studentId={studentId}
            studentName={studentName}
            currentKey={presentationKey(right)}
            previousKey={presentationKey(left)}
          />
        </Suspense>
      )}
    </div>
  );
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && isFinite(v)) return v;
  if (typeof v === "string") {
    const n = parseFloat(v.replace(",", "."));
    return isFinite(n) ? n : null;
  }
  return null;
}
