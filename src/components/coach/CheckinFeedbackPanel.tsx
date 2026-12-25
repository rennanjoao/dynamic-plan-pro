import { lazyWithRetry } from "@/lib/lazyWithRetry";
/**
 * CheckinFeedbackPanel.tsx — Painel unificado de feedback do coach.
 *
 * Em tela larga, duas colunas (cada uma rola sozinha):
 *  - esquerda: EVIDÊNCIA — fotos do check-in anterior ao lado das atuais,
 *    variação das medidas e gráfico de evolução;
 *  - direita: CONTEXTO — alertas, resumo de IA, aderência, respostas do aluno
 *    e anamnese, com o campo de feedback sempre fixo embaixo.
 * Em tela estreita, tudo empilha numa coluna só.
 *
 * Ao enviar, salva em check_ins.coach_feedback E dispara o Edge Function
 * reply-to-student (mesma lógica de antes). O histórico completo e a exportação
 * em PDF ficam no CheckinHistoryDialog (botão "Histórico").
 *
 * Não altera RLS, schema ou comportamento do reply-to-student.
 */

import { useEffect, useState, lazy, Suspense, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sb } from "@/integrations/supabase/untyped";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Loader2, Send, ChevronDown, ChevronUp, Sparkles, Pencil, History, ClipboardList, SkipForward, MessageSquareReply, PersonStanding, MonitorPlay, MessageCircle } from "lucide-react";
import { enterPresentationFullscreen } from "@/components/coach/presentation/fullscreen";
import { toast } from "sonner";
import {
  CHECKIN_SECTIONS, CHECKIN_METRICS, CHECKIN_HIGHLIGHT_KEYS,
  colorForDelta, weightPolarityForGoal,
} from "@/lib/checkInSchema";
import type { StudentStatus } from "@/hooks/useCoachStudents";
import CheckinPayloadAnswers from "@/components/coach/CheckinPayloadAnswers";
import CheckinFullEditor from "@/components/coach/CheckinFullEditor";
import { CheckinHistoryDialog } from "@/components/coach/dashboard/CheckinHistoryDialog";
import { AlertBadge, WeightTrendBadge } from "@/components/coach/dashboard/dashboardUtils";
import { Private, PrivateImg } from "@/components/coach/PrivacyMode";
import { triageClasses, triageLabel } from "@/lib/protocolRenewalTriage";
import { resolveCheckinPhotos } from "@/lib/photoAnnotations";
import CheckinPhotoCompare from "@/components/coach/CheckinPhotoCompare";
import CheckinTriageBar from "@/components/coach/CheckinTriageBar";
import { answerText, buildCheckinTriage, TRIAGE_TEXT_FIELDS, type TriageFeelRow, type TriageNote } from "@/lib/checkinTriage";
import { PAIN_CONTEXT } from "@/lib/painReport";
import { loadFeedbackDraft, saveFeedbackDraft } from "@/lib/feedbackDraft";
import { normalizeWhatsapp } from "@/lib/inviteMessage";
const PostureQuickDialogLazy = lazyWithRetry(() => import("@/components/coach/posture/PostureQuickDialog"));
const PhotoPresentationLazy = lazyWithRetry(() => import("@/components/coach/presentation/PhotoPresentation"));
import { cn } from "@/lib/utils";
import { hasCoachFeedback, pickCheckinToOpen, unansweredSinceLastReply, waitingLabel } from "@/lib/coachPending";
import { fetchHandledAt } from "@/lib/coachCheckinMarks";
import { functionErrorMessage } from "@/lib/functionError";

const AnamnesisViewerLazy = lazyWithRetry(() => import("@/components/anamnesis/AnamnesisViewer"));
const ProgressChartLazy = lazyWithRetry(() =>
  import("@/components/student/ProgressChart").then((m) => ({ default: m.ProgressChart })),
);

const CHECKIN_COLUMNS = "id, submitted_at, current_metrics, payload, coach_feedback, photo_url, feedback_read_at";

interface CheckinRow {
  id: string;
  submitted_at: string;
  current_metrics: Record<string, unknown> | null;
  payload: Record<string, unknown> | null;
  coach_feedback: string | null;
  photo_url: string | null;
  feedback_read_at: string | null;
}

interface Props {
  /** Objeto completo do aluno (novo). Se ausente, cai no par studentId/studentName por compatibilidade. */
  student?: StudentStatus | null;
  studentId?: string | null;
  studentName?: string;
  open: boolean;
  onClose: () => void;
  /** Abre um check-in específico em vez de escolher sozinho (ex.: "Responder" no histórico da ficha). */
  initialCheckinId?: string | null;
  /**
   * Próximo aluno aguardando resposta (fora este). Quando existe, aparece o
   * botão "Enviar e abrir o próximo".
   */
  nextStudent?: StudentStatus | null;
  onOpenNext?: (next: StudentStatus) => void;
}

export default function CheckinFeedbackPanel(props: Props) {
  const { open, onClose, student, initialCheckinId, nextStudent, onOpenNext } = props;
  const queryClient = useQueryClient();
  const feedbackRef = useRef<HTMLTextAreaElement | null>(null);
  const studentId = student?.id ?? props.studentId ?? null;
  const studentName = student?.name ?? props.studentName ?? "Aluno";
  const [loading, setLoading] = useState(false);
  const [ci, setCi] = useState<CheckinRow | null>(null);
  // Check-in imediatamente ANTERIOR ao que está aberto (base das variações e das fotos "anterior").
  const [previous, setPrevious] = useState<CheckinRow | null>(null);
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const [showAnamnesis, setShowAnamnesis] = useState(false);
  const [insight, setInsight] = useState<{ changes?: string[]; hypotheses?: string[]; alerts?: string[]; pontos?: unknown[] } | null>(null);
  const [readingAi, setReadingAi] = useState(false);
  // Respostas de "onde você sentiu" desde o check-in anterior (entram na triagem).
  const [feel, setFeel] = useState<TriageFeelRow[]>([]);
  // Recados do fim do treino e avisos de dor no mesmo período.
  const [notes, setNotes] = useState<TriageNote[]>([]);
  const [painAlerts, setPainAlerts] = useState<TriageNote[]>([]);
  const [whatsapp, setWhatsapp] = useState("");
  // Resposta destacada depois de tocar num ponto do topo.
  const [highlight, setHighlight] = useState<string | null>(null);
  const contextRef = useRef<HTMLDivElement | null>(null);
  const [adjustDraft, setAdjustDraft] = useState<{
    action: string;
    action_rationale: string | null;
    estrategia_identificada: string | null;
    resumo: string | null;
    sugestoes: Array<{ id: string; categoria: string; alvo: string; valorAtual?: string; valorSugerido: string; motivo: string }>;
  } | null>(null);
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [fullEditorOpen, setFullEditorOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [postureOpen, setPostureOpen] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [allCheckins, setAllCheckins] = useState<{ id: string; submitted_at: string; coach_feedback: string | null }[]>([]);
  // Última vez que o coach publicou o protocolo deste aluno: publicar depois do check-in conta como resposta.
  const [handledAt, setHandledAt] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !studentId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      // Primeiro a lista leve: com ela escolhemos QUAL check-in abrir — o mais
      // antigo ainda sem resposta (antes abria sempre o mais recente e o
      // pendente mais antigo ficava escondido no seletor).
      const [{ data: listData }, handled] = await Promise.all([
        sb
          .from("check_ins")
          .select("id, submitted_at, coach_feedback")
          .eq("student_id", studentId)
          .order("submitted_at", { ascending: false })
          .limit(60),
        fetchHandledAt(studentId),
      ]);
      if (cancelled) return;
      setHandledAt(handled);
      const list = (listData as { id: string; submitted_at: string; coach_feedback: string | null }[]) || [];
      setAllCheckins(list);
      const targetId =
        (initialCheckinId && list.some((c) => c.id === initialCheckinId) ? initialCheckinId : null) ??
        pickCheckinToOpen(list, handled)?.id ??
        null;
      let row: CheckinRow | null = null;
      if (targetId) {
        const { data } = await sb
          .from("check_ins")
          .select(CHECKIN_COLUMNS)
          .eq("id", targetId)
          .maybeSingle();
        row = (data as CheckinRow) ?? null;
      }
      if (cancelled) return;
      setCi(row);
      setFeedback((row && loadFeedbackDraft(row.id)) ?? row?.coach_feedback ?? "");
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [open, studentId, initialCheckinId]);

  // Busca o check-in imediatamente anterior ao que está aberto. Acompanha a troca
  // pelo seletor: assim as variações e as fotos "anterior" sempre comparam com o
  // check-in certo (e não com o 2º mais recente, como antes).
  useEffect(() => {
    if (!open || !studentId || !ci?.submitted_at) { setPrevious(null); return; }
    let cancelled = false;
    setPrevious(null);
    (async () => {
      const { data } = await sb
        .from("check_ins")
        .select(CHECKIN_COLUMNS)
        .eq("student_id", studentId)
        .lt("submitted_at", ci.submitted_at)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled) setPrevious((data as CheckinRow) ?? null);
    })();
    return () => { cancelled = true; };
  }, [open, studentId, ci?.id, ci?.submitted_at]);

  useEffect(() => {
    if (!open) {
      setShowAnamnesis(false);
    }
  }, [open]);

  useEffect(() => {
    if (!ci?.id) { setInsight(null); return; }
    let cancelled = false;
    (async () => {
      const { data } = await sb
        .from("checkin_ai_insights")
        .select("summary")
        .eq("check_in_id", ci.id)
        .maybeSingle();
      if (!cancelled) setInsight(data?.summary ?? null);
    })();
    return () => { cancelled = true; };
  }, [ci?.id]);

  useEffect(() => {
    if (!ci?.id) { setAdjustDraft(null); return; }
    let cancelled = false;
    (async () => {
      const { data } = await sb
        .from("checkin_ai_adjustment_draft")
        .select("action, action_rationale, estrategia_identificada, resumo, sugestoes")
        .eq("check_in_id", ci.id)
        .maybeSingle();
      if (!cancelled) setAdjustDraft(data ?? null);
    })();
    return () => { cancelled = true; };
  }, [ci?.id]);

  useEffect(() => {
    setFeel([]);
    setHighlight(null);
    if (!open || !studentId || !ci?.submitted_at) return;
    let cancelled = false;
    (async () => {
      const until = new Date(ci.submitted_at);
      const since = previous?.submitted_at ?? new Date(until.getTime() - 30 * 86_400_000).toISOString();
      const { data } = await sb
        .from("workout_exercise_feel")
        .select("exercise_name, felt")
        .eq("user_id", studentId)
        .gte("created_at", since)
        .lte("created_at", ci.submitted_at)
        .limit(200);
      if (!cancelled) setFeel(Array.isArray(data) ? (data as TriageFeelRow[]) : []);
    })();
    return () => { cancelled = true; };
  }, [open, studentId, ci?.id, ci?.submitted_at, previous?.submitted_at]);

  // No check-in mais recente entra também o que veio depois dele: uma dor
  // avisada enquanto o check-in espera resposta não pode ficar de fora.
  const isLatestCheckin = !!ci && allCheckins[0]?.id === ci.id;

  useEffect(() => {
    setNotes([]);
    setPainAlerts([]);
    if (!open || !studentId || !ci?.submitted_at) return;
    let cancelled = false;
    (async () => {
      const since = previous?.submitted_at ?? new Date(new Date(ci.submitted_at).getTime() - 30 * 86_400_000).toISOString();
      const until = isLatestCheckin ? new Date(Date.now() + 86_400_000).toISOString() : ci.submitted_at;
      const [sessions, alerts] = await Promise.all([
        sb.from("workout_sessions")
          .select("started_at, notes")
          .eq("user_id", studentId)
          .gte("started_at", since)
          .lte("started_at", until)
          .order("started_at", { ascending: false })
          .limit(60),
        sb.from("coach_notifications")
          .select("created_at, message")
          .eq("student_id", studentId)
          .eq("context", PAIN_CONTEXT)
          .gte("created_at", since)
          .lte("created_at", until)
          .order("created_at", { ascending: false })
          .limit(60),
      ]);
      if (cancelled) return;
      const rows = (value: unknown) => (Array.isArray(value) ? value : []) as Array<Record<string, string | null>>;
      setNotes(rows(sessions?.data).filter((r) => r.notes?.trim()).map((r) => ({ date: r.started_at!, text: r.notes! })));
      setPainAlerts(rows(alerts?.data).filter((r) => r.message).map((r) => ({ date: r.created_at!, text: r.message! })));
    })().catch((err) => console.warn("[feedback] recados do treino não carregaram", err));
    return () => { cancelled = true; };
  }, [open, studentId, ci?.id, ci?.submitted_at, previous?.submitted_at, isLatestCheckin]);

  useEffect(() => {
    setWhatsapp("");
    if (!open || !studentId) return;
    let cancelled = false;
    (async () => {
      const { data } = await sb
        .from("anamnesis")
        .select("payload")
        .eq("student_id", studentId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const raw = (data?.payload as Record<string, unknown> | undefined)?.whatsapp;
      if (!cancelled) setWhatsapp(typeof raw === "string" ? normalizeWhatsapp(raw) : "");
    })().catch(() => { /* sem número: o botão não aparece */ });
    return () => { cancelled = true; };
  }, [open, studentId]);

  // Fechar sem querer (clique fora, Esc) não apaga o que foi escrito.
  useEffect(() => {
    if (ci?.id) saveFeedbackDraft(ci.id, feedback, ci.coach_feedback);
  }, [ci?.id, ci?.coach_feedback, feedback]);
  const hasUnsentDraft = !!ci && !!feedback.trim() && feedback.trim() !== (ci.coach_feedback ?? "").trim();

  // Abre a conversa e deixa o texto copiado: nada do feedback vai no endereço.
  const openWhatsapp = () => {
    const text = feedback.trim();
    if (text) {
      void navigator.clipboard?.writeText(text)
        .then(() => toast.success("Texto do feedback copiado: é só colar na conversa."))
        .catch(() => { /* sem permissão de copiar */ });
    }
    window.open(`https://wa.me/${whatsapp}`, "_blank", "noopener,noreferrer");
  };

  const triage = useMemo(
    () => buildCheckinTriage({ payload: ci?.payload, previousPayload: previous?.payload, aiPoints: insight?.pontos, feel, notes, painAlerts }),
    [ci, previous, insight, feel, notes, painAlerts],
  );
  const canReadWithAi = !!ci && !Array.isArray(insight?.pontos)
    && TRIAGE_TEXT_FIELDS.some((key) => !!answerText(ci.payload, key));

  const readWithAi = async () => {
    if (!ci?.id) return;
    setReadingAi(true);
    try {
      const { error } = await supabase.functions.invoke("checkin-insight", { body: { checkInId: ci.id } });
      if (error) throw new Error(await functionErrorMessage(error, "Não foi possível ler agora."));
      const { data } = await sb.from("checkin_ai_insights").select("summary").eq("check_in_id", ci.id).maybeSingle();
      setInsight(data?.summary ?? null);
      if (!Array.isArray(data?.summary?.pontos)) toast.error("A IA não devolveu o resumo do texto. Tente de novo mais tarde.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível ler agora.");
    } finally {
      setReadingAi(false);
    }
  };

  const jumpToAnswer = (field: string) => {
    setHighlight(field);
    const row = contextRef.current?.querySelector(`[data-field="${field}"]`);
    row?.scrollIntoView?.({ behavior: "smooth", block: "center" });
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const fmtShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

  // Mesma regra do EvolutionComparison: inclui o formato antigo (photo_url).
  const currentPhotos = useMemo(() => resolveCheckinPhotos(ci?.payload, ci?.photo_url), [ci]);
  const previousPhotos = useMemo(() => resolveCheckinPhotos(previous?.payload, previous?.photo_url), [previous]);

  const isEditingExisting = !!(ci?.coach_feedback && ci.coach_feedback.trim());
  // Check-ins deste aluno ainda sem resposta (do mais antigo ao mais novo).
  const pendingHere = useMemo(() => unansweredSinceLastReply(allCheckins, handledAt), [allCheckins, handledAt]);
  const ciIsPending = !!ci && pendingHere.some((p) => p.id === ci.id);

  const scrollToFeedback = () => {
    feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    // foco depois da rolagem, para o teclado do celular não "pular" a tela
    window.setTimeout(() => feedbackRef.current?.focus({ preventScroll: true }), 350);
  };

  const refreshCoachLists = () =>
    queryClient.invalidateQueries({
      predicate: (q) =>
        typeof q.queryKey[0] === "string" &&
        ((q.queryKey[0] as string).startsWith("coach-students") || q.queryKey[0] === "coach-cycle-summary"),
    });

  const selectCheckin = async (id: string) => {
    if (!id || id === ci?.id) return;
    const { data } = await sb
      .from("check_ins")
      .select(CHECKIN_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (!data) return;
    setCi(data as CheckinRow);
    setFeedback(loadFeedbackDraft(id) ?? (data as CheckinRow).coach_feedback ?? "");
  };

  const metricDeltas = useMemo(() => {
    const cur = (ci?.current_metrics || {}) as Record<string, unknown>;
    const prev = (previous?.current_metrics || {}) as Record<string, unknown>;
    return CHECKIN_METRICS.map((m) => {
      const cv = typeof cur[m.key] === "number" ? (cur[m.key] as number) : Number(cur[m.key]);
      const pv = typeof prev[m.key] === "number" ? (prev[m.key] as number) : Number(prev[m.key]);
      const hasCur = !isNaN(cv);
      const hasPrev = !isNaN(pv);
      return {
        key: m.key,
        label: m.label,
        unit: m.unit,
        value: hasCur ? cv : null,
        delta: hasCur && hasPrev ? cv - pv : null,
      };
    }).filter((x) => x.value !== null);
  }, [ci, previous]);


  const highlightChips = useMemo(() => {
    const p = (ci?.payload || {}) as Record<string, unknown>;
    const labelMap: Record<string, string> = {};
    for (const sec of CHECKIN_SECTIONS) {
      for (const f of sec.fields) labelMap[f.key] = f.label;
    }
    return CHECKIN_HIGHLIGHT_KEYS
      .map((k) => ({ key: k, label: labelMap[k] || k, value: p[k] }))
      .filter((c) => c.value !== undefined && c.value !== null && c.value !== "");
  }, [ci]);

  const handleSend = async (goNext = false) => {
    if (!studentId) return;
    const msg = feedback.trim();
    if (!msg) {
      toast.error("Escreva o feedback antes de enviar.");
      return;
    }
    if (!ci?.id) {
      toast.error("Nenhum check-in encontrado para salvar o feedback.");
      return;
    }
    setSending(true);
    let savedOk = false;
    let notifiedOk = false;
    const isEdit = !!(ci.coach_feedback && ci.coach_feedback.trim());
    try {
      const { error: updErr } = await sb
        .from("check_ins")
        .update({ coach_feedback: msg })
        .eq("id", ci.id);
      if (updErr) throw new Error(`Falha ao salvar feedback: ${updErr.message}`);
      savedOk = true;
      saveFeedbackDraft(ci.id, "", null);

      // Edição de um feedback já enviado: o aluno NÃO recebe nova notificação
      // (nem e-mail, nem alerta) — apenas o texto é atualizado silenciosamente.
      if (isEdit) {
        toast.success("Feedback atualizado (sem novo aviso ao aluno).");
        refreshCoachLists();
        setCi((prev) => prev ? { ...prev, coach_feedback: msg } : prev);
        setAllCheckins((prev) => prev.map((r) => r.id === ci.id ? { ...r, coach_feedback: msg } : r));
        return;
      }

      const { error: fnErr } = await supabase.functions.invoke("reply-to-student", {
        body: { studentId, message: msg, context: "Check-in" },
      });
      if (fnErr) throw new Error(`Feedback salvo, mas o envio ao aluno falhou: ${fnErr.message}`);
      notifiedOk = true;

      toast.success("Feedback salvo e enviado ao aluno.");
      setCi((prev) => prev ? { ...prev, coach_feedback: msg } : prev);
      const updatedList = allCheckins.map((r) => r.id === ci.id ? { ...r, coach_feedback: msg } : r);
      setAllCheckins(updatedList);
      refreshCoachLists();

      if (goNext) {
        // Primeiro os outros check-ins pendentes DESTE aluno; depois o próximo aluno da fila.
        const sameStudentNext = unansweredSinceLastReply(updatedList, handledAt).find((r) => r.id !== ci.id);
        if (sameStudentNext) {
          await selectCheckin(sameStudentNext.id);
        } else if (nextStudent && onOpenNext) {
          onOpenNext(nextStudent);
        } else {
          onClose();
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro inesperado.";
      if (savedOk && !notifiedOk) {
        toast.error(message);
      } else if (!savedOk) {
        toast.error(message);
      }
    } finally {
      setSending(false);
    }
  };

  const handleGenerateDraft = async () => {
    if (!ci?.id) return;
    setGeneratingDraft(true);
    try {
      const { data, error } = await supabase.functions.invoke("checkin-feedback-draft", {
        body: { checkInId: ci.id },
      });
      if (error) throw new Error(await functionErrorMessage(error, "Erro ao gerar rascunho."));
      const draft = (data as { draft?: string })?.draft;
      if (draft) setFeedback(draft);
      else toast.error("Não foi possível gerar o rascunho.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao gerar rascunho.");
    } finally {
      setGeneratingDraft(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={cn(
          "max-h-[92vh] overflow-y-auto flex flex-col lg:overflow-hidden",
          ci ? "max-w-6xl" : "max-w-2xl",
        )}
      >
        <DialogHeader>
          <DialogTitle>Resumo do Check-in — <Private>{studentName}</Private></DialogTitle>
        </DialogHeader>

        {student && (
          <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-border">
            {student.goal && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-muted/40 text-foreground border-border uppercase tracking-wider">
                {student.goal}
              </span>
            )}
            <AlertBadge
              level={student.alertLevel}
              daysSinceLastFeedback={student.daysSinceLastFeedback}
              warningDays={student.warningDays}
              criticalDays={student.criticalDays}
              lastFeedback={student.lastFeedback}
            />
            <WeightTrendBadge student={student} />
            <span className="text-[10px] text-muted-foreground ml-auto">
              {student.daysSinceLastFeedback >= 999
                ? "Sem check-in ainda"
                : `Último check-in há ${student.daysSinceLastFeedback} dia${student.daysSinceLastFeedback === 1 ? "" : "s"}`}
            </span>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
          </div>
        ) : (
          <>
          {ci && (
            <CheckinTriageBar
              key={ci.id}
              items={triage}
              onJump={jumpToAnswer}
              onReadWithAi={canReadWithAi ? readWithAi : undefined}
              readingAi={readingAi}
            />
          )}
          <div className={cn("grid grid-cols-1 gap-4 lg:min-h-0 lg:flex-1", ci && "lg:grid-cols-2 lg:grid-rows-[minmax(0,1fr)]")}>
            {/* ── Coluna esquerda: EVIDÊNCIA (fotos anterior × atual, variação, gráfico) ── */}
            {ci && (
              <div className="space-y-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
                <p className="text-xs text-muted-foreground">Check-in: {fmtDate(ci.submitted_at)}</p>
                {ciIsPending && (
                  <div
                    data-testid="pending-reply-banner"
                    className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-400"
                  >
                    <MessageSquareReply className="w-4 h-4 shrink-0" />
                    <span>
                      Aguardando sua resposta · enviado {waitingLabel(ci.submitted_at)}
                      {pendingHere.length > 1 && ` · ${pendingHere.length} check-ins sem resposta deste aluno`}
                    </span>
                  </div>
                )}

                <CheckinPhotoCompare
                  current={currentPhotos}
                  previous={previousPhotos}
                  currentLabel={fmtShortDate(ci.submitted_at)}
                  previousLabel={previous ? fmtShortDate(previous.submitted_at) : null}
                />
                {Object.keys(currentPhotos).length > 0 && studentId && (
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    onClick={() => { enterPresentationFullscreen(); setPresenting(true); }}
                    data-testid="open-presentation"
                  >
                    <MonitorPlay className="w-4 h-4 mr-1.5" /> Apresentar em tela cheia
                  </Button>
                )}
                {Object.keys(currentPhotos).length > 0 && studentId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setPostureOpen(true)}
                    data-testid="open-posture-quick"
                  >
                    <PersonStanding className="w-4 h-4 mr-1.5" /> Marcar postura nestas fotos
                  </Button>
                )}

                {metricDeltas.length > 0 && (
                  <div className="space-y-1 border-t border-border pt-3">
                    {previous && (
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground pb-1">
                        Variação vs check-in de {fmtShortDate(previous.submitted_at)}
                      </p>
                    )}
                    {metricDeltas.map((m) => {
                      const cls = colorForDelta(m.delta, m.key === "peso" ? weightPolarityForGoal(student?.goal) : undefined);
                      return (
                        <div key={m.key} className="flex justify-between items-center text-xs py-0.5">
                          <span className="text-muted-foreground">{m.label}</span>
                          <span className="flex items-center gap-2">
                            <span className="font-medium">{m.value} {m.unit}</span>
                            {m.delta != null && (
                              <span className={`font-semibold tabular-nums ${cls}`}>
                                ({m.delta > 0 ? "+" : ""}{m.delta.toFixed(1)})
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {studentId && (
                  <Suspense fallback={
                    <div className="flex justify-center py-8">
                      <Loader2 className="w-5 h-5 animate-spin text-primary" />
                    </div>
                  }>
                    <ProgressChartLazy studentId={studentId} />
                  </Suspense>
                )}
              </div>
            )}

            {/* ── Coluna direita: CONTEXTO (rola) + FEEDBACK (fixo embaixo) ── */}
            <div className="flex flex-col gap-4 lg:min-h-0">
              <div ref={contextRef} className="space-y-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
                {/* Insight de IA — movido para o topo */}
                {insight && ((insight.changes?.length ?? 0) > 0 || (insight.hypotheses?.length ?? 0) > 0 || (insight.alerts?.length ?? 0) > 0) && (
                  <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                    <label className="text-xs font-semibold text-primary uppercase tracking-wider">
                      Resumo automático (IA) — o que mudou
                    </label>
                    {(insight.changes?.length ?? 0) > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase mb-1">Mudanças</p>
                        <ul className="list-disc pl-4 text-xs space-y-0.5">
                          {insight.changes!.map((c, i) => <li key={i}>{c}</li>)}
                        </ul>
                      </div>
                    )}
                    {(insight.hypotheses?.length ?? 0) > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase mb-1">Hipóteses</p>
                        <ul className="list-disc pl-4 text-xs space-y-0.5">
                          {insight.hypotheses!.map((c, i) => <li key={i}>{c}</li>)}
                        </ul>
                      </div>
                    )}
                    {(insight.alerts?.length ?? 0) > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-amber-600 uppercase mb-1">Alertas</p>
                        <ul className="list-disc pl-4 text-xs space-y-0.5 text-amber-700">
                          {insight.alerts!.map((c, i) => <li key={i}>{c}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Chips de aderência a partir de CHECKIN_HIGHLIGHT_KEYS */}
                {adjustDraft && (
                  <div className={`space-y-2 rounded-lg border p-3 ${triageClasses(adjustDraft.action).box}`}>
                    <div className="flex items-center gap-2">
                      <Sparkles className={`w-3.5 h-3.5 ${triageClasses(adjustDraft.action).text}`} />
                      <span className={`text-xs font-semibold uppercase tracking-wider ${triageClasses(adjustDraft.action).text}`}>
                        Triagem da IA — {triageLabel(adjustDraft.action)}
                      </span>
                    </div>
                    {adjustDraft.action_rationale && (
                      <p className="text-xs text-foreground/90">{adjustDraft.action_rationale}</p>
                    )}
                    {adjustDraft.estrategia_identificada && (
                      <p className="text-[11px] text-muted-foreground">
                        Estratégia respeitada: {adjustDraft.estrategia_identificada}
                      </p>
                    )}
                    {(adjustDraft.sugestoes?.length ?? 0) > 0 ? (
                      <ul className="list-disc pl-4 text-xs space-y-0.5">
                        {adjustDraft.sugestoes.map((s) => (
                          <li key={s.id}>
                            <span className="font-medium">{s.alvo}</span>
                            {s.valorAtual ? ` — ${s.valorAtual} → ${s.valorSugerido}` : ` — ${s.valorSugerido}`}
                            <span className="text-muted-foreground"> · {s.motivo}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">Nenhum ajuste de protocolo sugerido para este check-in.</p>
                    )}
                    {(adjustDraft.sugestoes?.length ?? 0) > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        Abra o editor de protocolo do aluno e use “Renovar ciclo (IA)” para revisar e aplicar.
                      </p>
                    )}
                  </div>
                )}

                {highlightChips.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">Aderência</p>
                    <div className="flex flex-wrap gap-1.5">
                      {highlightChips.map((c) => (
                        <span
                          key={c.key}
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border border-border bg-muted/40"
                        >
                          <span className="text-muted-foreground">{c.label}:</span>
                          <span className="font-semibold text-foreground">{String(c.value)}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}


                {!ci ? (
                  <p className="text-sm text-muted-foreground italic text-center py-6">
                    Sem check-in registrado ainda.
                  </p>
                ) : (
                  /* Respostas completas por seção (fotos ficam de fora — já exibidas ao lado) */
                  <CheckinPayloadAnswers payload={ci.payload} showPhotos={false} highlight={highlight} />
                )}

                <Collapsible open={showAnamnesis} onOpenChange={setShowAnamnesis}>
                  <CollapsibleTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full justify-between">
                      <span className="flex items-center gap-2">
                        <ClipboardList className="w-4 h-4 text-primary" />
                        Anamnese
                      </span>
                      {showAnamnesis ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-3">
                    {showAnamnesis && studentId && (
                      <Suspense fallback={
                        <div className="flex justify-center py-8">
                          <Loader2 className="w-5 h-5 animate-spin text-primary" />
                        </div>
                      }>
                        <AnamnesisViewerLazy studentId={studentId} studentName={studentName} showProgressChart={false} />
                      </Suspense>
                    )}
                  </CollapsibleContent>
                </Collapsible>
              </div>

              <div className="space-y-2 border-t border-border pt-3 shrink-0">
                <div className="flex flex-wrap gap-2 mb-1">
                  <Button type="button" variant="outline" size="sm" onClick={() => setFullEditorOpen(true)} disabled={!studentId}>
                    <Pencil className="w-3.5 h-3.5 mr-1.5" /> Editar completo
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setHistoryOpen(true)} disabled={!studentId}>
                    <History className="w-3.5 h-3.5 mr-1.5" /> Histórico
                  </Button>
                  {whatsapp && (
                    <Button type="button" variant="outline" size="sm" onClick={openWhatsapp} data-testid="open-whatsapp">
                      <MessageCircle className="w-3.5 h-3.5 mr-1.5" /> WhatsApp
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-primary uppercase tracking-wider">
                    {isEditingExisting ? "Editar feedback" : "Orientação Técnica"}
                  </label>
                  <Button
                    type="button"
                    onClick={handleGenerateDraft}
                    variant="outline"
                    size="sm"
                    disabled={!ci || generatingDraft || sending}
                  >
                    {generatingDraft ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                    Gerar rascunho
                  </Button>
                </div>
                {allCheckins.length > 1 && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground shrink-0">Check-in:</span>
                    <select
                      value={ci?.id ?? ""}
                      onChange={(e) => selectCheckin(e.target.value)}
                      className="min-w-0 flex-1 text-base md:text-xs rounded-md border border-border bg-background px-2 py-1.5"
                      disabled={sending}
                    >
                      {allCheckins.map((c) => (
                        <option key={c.id} value={c.id}>
                          {fmtDate(c.submitted_at)}{" "}
                          {hasCoachFeedback(c.coach_feedback)
                            ? "· respondido"
                            : pendingHere.some((p) => p.id === c.id) ? "· aguardando resposta" : "· sem feedback"}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <Textarea
                  ref={feedbackRef}
                  data-testid="feedback-textarea"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder={isEditingExisting
                    ? "Edite o feedback já enviado. O aluno não recebe novo aviso."
                    : "Escreva aqui o feedback que será salvo no check-in e enviado ao aluno…"}
                  rows={5}
                  className="text-sm"
                  disabled={sending || !ci}
                />
                {isEditingExisting && (
                  <p className="text-[11px] text-muted-foreground">
                    Este check-in já tem feedback: salvar apenas atualiza o texto, sem notificar o aluno novamente.
                  </p>
                )}
                {hasUnsentDraft && (
                  <p className="text-[11px] text-muted-foreground" data-testid="feedback-draft-note">
                    Rascunho guardado neste aparelho, ainda não enviado.{" "}
                    <button type="button" className="underline hover:text-foreground" onClick={() => setFeedback(ci?.coach_feedback ?? "")}>
                      Descartar
                    </button>
                  </p>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  {!isEditingExisting && (pendingHere.some((p) => p.id !== ci?.id) || (nextStudent && onOpenNext)) && (
                    <Button
                      onClick={() => handleSend(true)}
                      disabled={sending || !ci}
                      size="sm"
                      variant="outline"
                      data-testid="send-and-next"
                    >
                      <SkipForward className="w-4 h-4 mr-2" />
                      Enviar e abrir o próximo
                    </Button>
                  )}
                  <Button onClick={() => handleSend(false)} disabled={sending || !ci} size="sm">
                    {sending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4 mr-2" />
                    )}
                    {isEditingExisting ? "Salvar alterações" : "Enviar feedback"}
                  </Button>
                </div>
                {!isEditingExisting && nextStudent && !pendingHere.some((p) => p.id !== ci?.id) && (
                  <p className="text-[11px] text-muted-foreground text-right">
                    Próximo aguardando: <Private>{nextStudent.name}</Private>
                  </p>
                )}
              </div>
            </div>
          </div>
          </>
        )}

        {/* Celular: o campo de feedback fica no fim de uma página longa (fotos,
            medidas, gráfico, respostas…). Este botão fixo leva direto até ele. */}
        {!loading && ci && (
          <div className="lg:hidden sticky bottom-0 -mx-6 -mb-6 px-4 py-3 bg-background/95 backdrop-blur border-t border-border">
            <Button className="w-full h-11 gap-2" onClick={scrollToFeedback} data-testid="jump-to-feedback">
              <Pencil className="w-4 h-4" />
              {isEditingExisting ? "Ver / editar feedback" : "Escrever feedback"}
            </Button>
          </div>
        )}

        {studentId && ci && postureOpen && (
          <Suspense fallback={null}>
            <PostureQuickDialogLazy
              open={postureOpen}
              onClose={() => setPostureOpen(false)}
              studentId={studentId}
              source={{ kind: "checkin", id: ci.id, date: ci.submitted_at, photos: currentPhotos }}
            />
          </Suspense>
        )}

        {studentId && ci && presenting && (
          <Suspense fallback={null}>
            <PhotoPresentationLazy
              onClose={() => setPresenting(false)}
              studentId={studentId}
              studentName={studentName}
              currentKey={`checkin:${ci.id}`}
              previousKey={previous ? `checkin:${previous.id}` : null}
            />
          </Suspense>
        )}

        {studentId && fullEditorOpen && (
          <CheckinFullEditor
            open={fullEditorOpen}
            onOpenChange={setFullEditorOpen}
            studentId={studentId}
          />
        )}
        {studentId && historyOpen && (
          <CheckinHistoryDialog
            student={student ?? { id: studentId, name: studentName } as StudentStatus}
            open={historyOpen}
            onClose={() => setHistoryOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
