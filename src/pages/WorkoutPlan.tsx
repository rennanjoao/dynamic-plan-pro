import { Fragment, useState, useEffect, useMemo } from "react";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Activity, Info, History, StretchHorizontal, Play, ArrowUpDown, CalendarClock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ProtocolPayloadSchema, isMobilityExercise } from "@/lib/protocolSchema";
import { ExerciseNameButton } from "@/components/shared/ExerciseNameButton";
import ProtocolQuestionButton from "@/components/student/ProtocolQuestionButton";
import WorkoutPeriodizationView from "@/components/student/WorkoutPeriodizationView";
import { ExerciseAudioPlayer } from "@/components/shared/ExerciseAudioPlayer";
import { CadenceInfoButton, CadenceValue } from "@/components/shared/CadenceInfo";
import { ExerciseFlagBadge } from "@/components/shared/ExerciseFlagBadge";
import { ExerciseGroupHeader, GroupBadge, groupCardClass } from "@/components/shared/ExerciseGroupHeader";
import { groupInfoAt, groupRests } from "@/lib/exerciseGroups";
import WorkoutMode from "@/components/student/WorkoutMode";
import WorkoutHistory from "@/components/student/WorkoutHistory";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { slug } from "@/lib/slug";
import WorkoutStrategyHeader from "@/components/student/WorkoutStrategyHeader";
import { MobilityExerciseRow } from "@/components/student/MobilityExerciseRow";
import { MobilitySuggestedDrawer } from "@/components/student/MobilitySuggestedDrawer";
import { WorkoutGuideDrawer } from "@/components/student/WorkoutGuideDrawer";
import { useCurrentPeriodizationWeek } from "@/hooks/useCurrentPeriodizationWeek";
import { DEFAULT_WEEKS, type WeekMeta } from "@/lib/periodizationDefaults";
import { buildPeriodizationKey } from "@/lib/periodizationKey";
import { useAuthUserId } from "@/hooks/useAuthUserId";
import { PageLoader } from "@/components/ui/PageLoader";
import PreviewModeBar from "@/components/student/PreviewModeBar";
import PreviousProtocolButton from "@/components/student/PreviousProtocolButton";
import { LoadProgressionDrawer } from "@/components/student/LoadProgressionDrawer";

import { isSessionStale } from "@/hooks/useWorkoutSession";
import { useStudentBusyWeek, useSetMyBusyWeekMode } from "@/hooks/useBusyWeek";
import { applyWorkoutInversion, trainedYesterday } from "@/lib/workoutInversion";
import { resolveExerciseInWeek } from "@/lib/prescriptionResolve";
import { BUSY_KIND_LABEL, isBusyKey, nextBusyWorkoutKey } from "@/lib/busyWeek";
import { toast } from "sonner";
import { previewPayload } from "@/lib/coachPreview";
import { withOfflineFallback } from "@/lib/offlineCache";
import { LoadFailed, OfflineBanner } from "@/components/student/OfflineNotice";


const WEEKDAYS_LABEL: Record<string, string> = {
  seg: "Segunda", ter: "Terça", qua: "Quarta",
  qui: "Quinta", sex: "Sexta", sab: "Sábado", dom: "Domingo",
};

const TERM_INFO: Record<string, { label: string; desc: string }> = {
  reps:    { label: "Repetições", desc: "Quantidade de vezes que executa o movimento em cada série." },
  rest:    { label: "Descanso",   desc: "Tempo de recuperação entre séries. Respeite para manter qualidade." },
};

function InfoPopover({ termKey }: { termKey: keyof typeof TERM_INFO }) {
  const info = TERM_INFO[termKey];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-muted-foreground hover:text-primary inline-flex" aria-label={info.label}>
          <Info className="w-3 h-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-[220px] p-3">
        <p className="text-xs font-bold text-foreground mb-1">{info.label}</p>
        <p className="text-[11px] text-muted-foreground leading-relaxed">{info.desc}</p>
      </PopoverContent>
    </Popover>
  );
}

const WORKOUT_MODE_UI_KEY = (uid: string) => `workout_mode_ui_${uid}`;

/**
 * Bloco embutido, logo acima dos exercícios de força: "Mobilidade pré-treino".
 * Fechado por padrão; ao abrir, mostra cada exercício com o gif de execução.
 * `MobilityExerciseRow` agora vive em seu próprio arquivo (compartilhado com
 * o MobilitySuggestedDrawer acionado pelo header — ver import acima).
 */
function MobilityBlock({ exercises }: { exercises: any[] }) {
  const mobility = exercises.filter((ex) => isMobilityExercise(ex));
  if (mobility.length === 0) return null;
  return (
    <Accordion type="single" collapsible className="mt-2">
      <AccordionItem value="mobility" className="border-0">
        <AccordionTrigger className="py-2 hover:no-underline">
          <span className="flex items-center gap-2 text-sm font-bold text-primary">
            <StretchHorizontal className="w-4 h-4" />
            Mobilidade pré-treino
            <Badge variant="outline" className="text-[11px] border-primary/40 text-primary">{mobility.length}</Badge>
          </span>
        </AccordionTrigger>
        <AccordionContent className="pb-2 space-y-2">
          {mobility.map((ex: any, i: number) => (
            <MobilityExerciseRow key={i} ex={ex} />
          ))}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}


export default function WorkoutPlan() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const previewAs = searchParams.get("previewAs");
  const draftPreview = searchParams.get("draftPreview") === "1";
  const userId = useAuthUserId({ redirectTo: "/auth" });
  const [showWorkoutMode, setShowWorkoutMode] = useState(false);
  const [workoutModeDay, setWorkoutModeDay] = useState<string | undefined>(undefined);
  const [workoutModeWeek, setWorkoutModeWeek] = useState<number>(0);
  // Semana que o aluno escolheu manualmente no plano. null = acompanha a semana atual do sistema.
  // Só vive em memória: ao sair da tela/app, volta a seguir a semana em que o aluno realmente está.
  const [manualWeek, setManualWeek] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  // Drawer de "Mobilidade sugerida" aberto pelo link no header (WorkoutStrategyHeader).
  const [mobilityDrawerOpen, setMobilityDrawerOpen] = useState(false);
  const [mobilityDrawerExercises, setMobilityDrawerExercises] = useState<any[]>([]);
  const queryClient = useQueryClient();
  useWakeLock(showWorkoutMode);
  useHighlightTarget();

  // Entrada em 1 toque a partir da Home: /workout-plan?start=<dayKey>
  useEffect(() => {
    const startKey = searchParams.get("start");
    if (!startKey) return;
    setWorkoutModeDay(startKey);
    setShowWorkoutMode(true);
    const next = new URLSearchParams(searchParams);
    next.delete("start");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // ── Resiliência ao Reload (F5): restaura o Modo Treino aberto ──────────────
  // Sem isto, recarregar a página durante um treino em curso derruba o aluno
  // de volta para a lista de planos sem nenhum aviso (estado só existia em
  // memória volátil). Roda uma única vez, assim que o userId é conhecido.
  useEffect(() => {
    if (!userId) return;
    try {
      const raw = localStorage.getItem(WORKOUT_MODE_UI_KEY(userId));
      if (!raw) return;
      const saved = JSON.parse(raw);
      // Só restaura se o registro for recente. Sem esse limite, o Modo Treino
      // reabria sozinho dias depois de um treino abandonado, pulando a tela
      // inicial e dando a impressão de treino em andamento.
      const fresh = !isSessionStale(saved?.savedAt);
      if (saved?.showWorkoutMode && fresh) {
        setShowWorkoutMode(true);
        setWorkoutModeDay(saved.workoutModeDay ?? undefined);
        setWorkoutModeWeek(saved.workoutModeWeek ?? 0);
      } else if (!fresh) {
        localStorage.removeItem(WORKOUT_MODE_UI_KEY(userId));
      }
    } catch { /* rascunho corrompido — ignora */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Persiste o estado do Modo Treino a cada mudança, e limpa quando é fechado
  // (via onClose ou finalização) — mantém a UI e o localStorage sempre em sincronia.
  useEffect(() => {
    if (!userId) return;
    try {
      if (showWorkoutMode) {
        localStorage.setItem(
          WORKOUT_MODE_UI_KEY(userId),
          JSON.stringify({ showWorkoutMode, workoutModeDay, workoutModeWeek, savedAt: Date.now() })
        );
      } else {
        localStorage.removeItem(WORKOUT_MODE_UI_KEY(userId));
      }
    } catch { /* quota etc. */ }
  }, [userId, showWorkoutMode, workoutModeDay, workoutModeWeek]);

  const offlineCopy = !previewAs && !draftPreview;
  const { data: plan, isLoading, isError, refetch } = useQuery({
    queryKey: ["student-workout-json", userId, draftPreview],
    enabled: !!userId,
    // Sem sinal a consulta precisa rodar mesmo assim, para cair na cópia do aparelho.
    networkMode: "always",
    refetchOnReconnect: true,
    queryFn: () => withOfflineFallback("treino", userId, offlineCopy, async () => {
      // 1) Fonte primária: protocols (gravação que o coach sempre garante que
      //    aconteceu — a réplica em coach_plans é "best effort" e pode falhar).
      const { data: protocol, error: protocolError } = await supabase
        .from("protocols")
        .select("id, payload, coach_id, student_first_viewed_at")
        .eq("student_id", userId)
        .eq("is_template", false)
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (protocolError) throw protocolError;

      const { data: draft } = draftPreview && protocol?.id
        ? await supabase.from("protocol_drafts").select("payload").eq("protocol_id", protocol.id).maybeSingle()
        : { data: null };
      const effective = previewPayload(draftPreview, userId) ?? draft?.payload ?? protocol?.payload;
      if (effective && Object.keys(effective as object).length > 0) {
        return {
          workout_periodization_json: effective,
          coach_id: protocol?.coach_id,
          // Dia em que a aluna abriu o protocolo: é daqui que a semana do ciclo passa a correr.
          student_first_viewed_at: protocol?.student_first_viewed_at ?? null,
        };
      }

      // 2) Fallback: coach_plans (cópia legada, só se não houver protocolo ativo)
      const { data, error } = await supabase
        .from("coach_plans")
        .select("workout_periodization_json, coach_id")
        .eq("student_id", userId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    }),
  });
  const planData = plan?.data;

  // [FIX] Sem isto, se o coach publicar um protocolo novo enquanto o aluno já
  // está com esta tela aberta, ela não atualiza sozinha.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`workout-plan-live-${userId}`)
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: "protocols", filter: `student_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["student-workout-json", userId] })
      )
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: "coach_plans", filter: `student_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["student-workout-json", userId] })
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  // Semana Corrida: plano secundário liberado pelo coach + escolha da aluna.
  const { data: busyData } = useStudentBusyWeek(userId);
  const setBusyMode = useSetMyBusyWeekMode(userId);

  const { data: coachProfile } = useQuery({
    queryKey: ["coach-profile-name", (planData as any)?.coach_id],
    enabled: !!(planData as any)?.coach_id,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name, team_name")
        .eq("user_id", (planData as any).coach_id)
        .maybeSingle();
      return data ?? null;
    },
  });

  // Nome do próprio aluno (para o WorkoutShareCard). Sem isto, o card de
  // compartilhamento cai para o rótulo genérico "Membro Elite Prime Hub".
  const { data: studentProfile } = useQuery({
    queryKey: ["student-profile-name", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", userId)
        .maybeSingle();
      return data ?? null;
    },
  });

  const rawPayload = planData?.workout_periodization_json || {};
  const parsed = ProtocolPayloadSchema.safeParse(rawPayload);
  const safePayload: any = parsed.success ? parsed.data : rawPayload;
  const protocolWorkouts = Array.isArray(safePayload?.workouts) ? safePayload.workouts : [];
  // Semana Corrida ativa → treinos e periodização do plano secundário; senão, os do protocolo.
  // Em seguida aplica a inversão de ordem configurada pelo coach (mobilidade sempre antes).
  const busyAssignment = draftPreview ? null : busyData?.assignment ?? null;
  const busyActive = !!busyAssignment && !!busyData?.active;
  const busySessions = busyData?.sessions ?? [];
  const todayDateKey = new Date().toDateString();
  type PlanDay = { key: string; focus?: string; exercises?: Array<{ name: string; [k: string]: unknown }>; __inverted?: boolean; [k: string]: unknown };
  type PlanWeek = WeekMeta & { isDeload?: boolean };
  type PlanPeriodization = { enabled?: boolean; weeks?: PlanWeek[]; overrides?: Record<string, Record<string, Record<string, unknown>>>; [k: string]: unknown } | undefined;
  const effective = useMemo(() => {
    const baseWorkouts = (busyActive ? busyAssignment!.payload.workouts : protocolWorkouts) as PlanDay[];
    const basePer = (busyActive ? busyAssignment!.payload.periodization : safePayload?.periodization) as PlanPeriodization;
    return applyWorkoutInversion(baseWorkouts, basePer, { today: new Date(), sessions: busySessions });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busyActive, busyAssignment, rawPayload, busySessions, todayDateKey]);
  const workouts = effective.workouts;
  const effectivePeriodization = effective.periodization;
  const effectivePayload: Record<string, unknown> = busyActive
    ? {
        ...safePayload,
        workouts,
        periodization: effectivePeriodization,
        weekDays: {},
        cardio: ((safePayload?.cardio ?? []) as Array<{ workoutKey?: string; associationType?: string }>).filter((c) => !(c.workoutKey && c.associationType === "workout")),
      }
      : { ...safePayload, workouts, periodization: effectivePeriodization };
  const periodizationEnabled: boolean = effectivePeriodization?.enabled ?? false;
  const weeks: PlanWeek[] =
    effectivePeriodization?.weeks?.length === 4
      ? effectivePeriodization.weeks
      : DEFAULT_WEEKS;
  // A semana corre em loop pelo calendário (não depende de a aluna treinar nem de usar o Modo Treino).
  const currentWeek = useCurrentPeriodizationWeek(
    periodizationEnabled,
    weeks.length,
    (planData as { student_first_viewed_at?: string | null } | null | undefined)?.student_first_viewed_at ?? null
  ) ?? 0;
  // Semana que o aluno está vendo: a escolhida por ele ou, sem escolha, a atual do sistema.
  const viewedWeek = Math.max(0, Math.min(manualWeek ?? currentWeek, weeks.length - 1));
  const currentPeriodizationKey = buildPeriodizationKey({
    enabled: periodizationEnabled,
    reps: weeks[currentWeek]?.reps,
    label: weeks[currentWeek]?.label,
    isDeload: weeks[currentWeek]?.isDeload,
  });

  // Treino de hoje (a partir do weekDays do protocolo) — abre por padrão e recebe badge.
  const WEEKDAY_ORDER = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
  const todayWorkoutKey: string | null = (() => {
    if (busyActive) return nextBusyWorkoutKey(workouts.map((w) => String(w.key)), busySessions);
    const weekDays = (safePayload?.weekDays as Record<string, string>) || {};
    const k = weekDays[WEEKDAY_ORDER[new Date().getDay()]];
    return k && k !== "REST" ? k : null;
  })();
  // Só afirma "descanso" se o coach marcou explicitamente (sem dias configurados, não diz nada).
  const todayIsRest: boolean = !busyActive &&
    ((safePayload?.weekDays as Record<string, string>) || {})[WEEKDAY_ORDER[new Date().getDay()]] === "REST";
  const todayIndex = todayWorkoutKey
    ? workouts.findIndex((w: any) => String(w.key) === todayWorkoutKey)
    : -1;

  if (isLoading) return <PageLoader />;

  if (isError && !plan) return <LoadFailed onRetry={() => void refetch()} onBack={() => navigate(-1)} />;


  const handleStartWorkout = (dayKey: string, week?: number) => {
    setWorkoutModeDay(dayKey);
    if (week !== undefined) setWorkoutModeWeek(week);
    setShowWorkoutMode(true);
  };

  // Accordion de treinos — visão simples para o aluno (sem painel de coach)
  const workoutAccordion = workouts.length === 0 ? (
    <p className="text-center text-muted-foreground italic py-10">
      Treinos ainda não publicados.
    </p>
  ) : (
    <Accordion
      type="single"
      collapsible
      className="w-full space-y-4"
      defaultValue={todayIndex >= 0 ? `workout-${todayIndex}` : undefined}
    >
      {workouts.map((day: any, i: number) => {
        // [FIX Tarefa 9] Letra exibida = posição no array (A, B, C, D…).
        // day.key permanece como identificador estável — usado em
        // handleStartWorkout, filtros de cardio e ID de âncora — para
        // não quebrar workout_sessions/periodização/CoachUpdates anchors.
        const letter = String.fromCharCode(65 + i);
        const isToday = i === todayIndex;
        return (
        <AccordionItem
          key={i}
          value={`workout-${i}`}
          className={`bg-card border rounded-xl shadow-none overflow-hidden ${isToday ? "border-primary/60 ring-1 ring-primary/30" : "border-border"}`}
        >
          <AccordionTrigger className="px-4 py-4 hover:no-underline hover:bg-muted/30">
            <div className="flex items-center gap-3 text-left flex-1 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-primary text-primary-foreground flex items-center justify-center font-black text-lg shrink-0">
                {letter}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base flex items-center gap-2 flex-wrap">
                  {isBusyKey(day.key) ? "Semana corrida" : "Treino"} {letter}
                  {isToday && (
                    <Badge className="text-[11px] px-1.5 py-0 h-4">{busyActive ? "Próximo" : "Hoje"}</Badge>
                  )}
                  {day.__inverted && (
                    <Badge variant="outline" className="text-[11px] px-1.5 py-0 h-4 gap-1 border-primary/40 text-primary" data-testid={`inverted-${day.key}`}>
                      <ArrowUpDown className="w-3 h-3" /> Ordem invertida hoje
                    </Badge>
                  )}
                </h3>
                <p className="text-xs text-muted-foreground">{day.focus || "Geral"}</p>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent className="px-4 pb-4 border-t border-border/40">
            <MobilityBlock exercises={Array.isArray(day.exercises) ? day.exercises : []} />
            <div className="space-y-4 mt-4">
              {(() => {
                const strengthRows = (Array.isArray(day.exercises) ? day.exercises : [])
                  .map((raw, fullIdx) => ({ raw, fullIdx }))
                  .filter(({ raw }) => !isMobilityExercise(raw as never));
                const resolved = strengthRows.map(({ raw, fullIdx }) => (periodizationEnabled
                  ? resolveExerciseInWeek(raw, { ...(effectivePeriodization ?? {}), enabled: true, weeks }, currentWeek, day.key, fullIdx)
                  : raw));
                const groupList = strengthRows.map(({ raw }) => raw as { groupId?: string });
                // Descanso entre os exercícios do bi-set: o que o coach pôs no exercício (não a semana).
                const rawRests = strengthRows.map(({ raw }) => (raw as { rest?: string }).rest);
                return strengthRows.map((_, idx) => {
                // Mesma regra do Modo Treino: exceção da semana > semana > exercício.
                const ex = resolved[idx];
                // Bi-set: os cards ficam juntos; descanso só no último.
                const group = groupInfoAt(groupList, idx);
                const gr = group ? groupRests(rawRests, group, resolved[group.end]?.rest) : null;
                return (
                <Fragment key={idx}>
                {group?.pos === 0 && <ExerciseGroupHeader size={group.size} rest={gr?.after} between={gr?.between} />}
                <div
                  id={`workout-${day.key}-exercise-${slug(ex.name)}`}
                  className={cn("bg-background border border-border/50 rounded-lg p-3", groupCardClass(group))}
                >
                  <h4 className="font-bold text-sm text-primary mb-2 flex items-start gap-2">
                    <GroupBadge group={group} />
                    <ExerciseNameButton name={ex.name} gifKey={ex.gifKey} withThumb />
                  </h4>

                  {(() => {
                    // Com periodização ativa, os blocos refletem a semana
                    // vigente (o aluno perde a barra de topo ao rolar a tela).
                    const wm = periodizationEnabled ? weeks[currentWeek] : null;
                    const vSets = ex.sets;
                    const vReps = ex.reps;
                    const vCadence = ex.cadence;
                    const vRest = group && group.pos < group.size - 1 ? gr?.between ?? "sem" : ex.rest;
                    return (
                      <>
                        {wm && (
                          <p className="text-[11px] font-bold uppercase tracking-wide text-primary/80 mb-1">
                            Semana {currentWeek + 1} de {weeks.length}
                          </p>
                        )}
                        <div className={`grid gap-2 mb-2 ${vCadence ? "grid-cols-4" : "grid-cols-3"}`}>
                          <div className="bg-muted/50 p-2 rounded text-center">
                            <p className="text-[11px] text-muted-foreground uppercase">Séries</p>
                            <p className="font-semibold text-sm">{vSets || "-"}</p>
                          </div>
                          <div className="bg-muted/50 p-2 rounded text-center">
                            <p className="text-[11px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                              Reps <InfoPopover termKey="reps" />
                            </p>
                            <p className="font-semibold text-sm">{vReps || "-"}</p>
                          </div>
                          {vCadence && (
                            <div className="bg-muted/50 p-2 rounded text-center">
                              <p className="text-[11px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                                Cadência <CadenceInfoButton value={vCadence} />
                              </p>
                              <p className="font-semibold text-sm tabular-nums tracking-wider"><CadenceValue value={vCadence} /></p>
                            </div>
                          )}
                          <div className="bg-muted/50 p-2 rounded text-center">
                            <p className="text-[11px] text-muted-foreground uppercase flex items-center justify-center gap-1">
                              Descanso <InfoPopover termKey="rest" />
                            </p>
                            <p className="font-semibold text-sm">{vRest || "-"}</p>
                          </div>
                        </div>
                      </>
                    );
                  })()}

                  <ExerciseFlagBadge exercise={ex} className="mb-2" />
                  {ex.notes && (
                    <p className="text-xs text-muted-foreground mt-2 italic bg-muted/30 p-2 rounded border-l-2 border-primary/50">
                      {ex.notes}
                    </p>
                  )}
                  {(ex as { audioPath?: string }).audioPath && (
                    <ExerciseAudioPlayer path={(ex as { audioPath?: string }).audioPath} className="mt-2" />
                  )}
                </div>
                </Fragment>
              );
              });
              })()}
            </div>
            {Array.isArray(safePayload?.cardio) &&
              safePayload.cardio.filter(
                (c: any) => c.workoutKey === day.key && c.associationType === "workout"
              ).length > 0 && (
                <div className="mt-4 pt-4 border-t border-border/40 space-y-2">
                  <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-primary" />
                    Aeróbico prescrito para este treino
                  </h4>
                  {safePayload.cardio
                    .filter((c: any) => c.workoutKey === day.key && c.associationType === "workout")
                    .map((c: any, ci: number) => (
                      <div key={ci} className="bg-background border border-border/50 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-sm text-primary">{c.type || "Aeróbico"}</span>
                          {c.duration && <Badge variant="outline" className="text-xs">{c.duration}</Badge>}
                        </div>
                        {c.intensity && <Badge variant="secondary" className="text-xs mr-1">{c.intensity}</Badge>}
                        {c.notes && <p className="text-xs text-muted-foreground italic mt-1">{c.notes}</p>}
                      </div>
                    ))}
                </div>
              )}
            <div className="mt-3">
              <Button
                size="sm"
                className="w-full gap-2"
                onClick={() => handleStartWorkout(day.key)}
              >
                Iniciar Treino {letter}
              </Button>
            </div>
            <ProtocolQuestionButton context="exercise" variant="full" />
          </AccordionContent>
        </AccordionItem>
        );
      })}
    </Accordion>
  );

  return (
    <div className="min-h-screen bg-background">
      <PreviewModeBar />
      <header className={`bg-background border-b px-4 py-3 flex items-center gap-3 shadow-none ${!previewAs ? "sticky top-0 z-40" : ""}`}>
        <Button aria-label="Voltar à área do aluno" variant="ghost" size="icon" onClick={() => navigate("/student-area")}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-foreground">Plano de Treino</h1>
          <p className="text-xs text-muted-foreground">Biomecânica e Periodização</p>
        </div>
        <PreviousProtocolButton studentId={userId} kind="treino" />
        <Button variant="ghost" size="sm" onClick={() => setShowHistory(true)} className="gap-1.5">
          <History className="w-4 h-4" /> Histórico
        </Button>

      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">

        {plan?.offlineSince && <OfflineBanner since={plan.offlineSince} onRetry={() => void refetch()} />}

        {busyAssignment && (
          <div className="rounded-xl border border-border bg-card p-4 space-y-3" data-testid="busy-week-switch">
            <div className="flex items-start gap-3">
              <CalendarClock className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold">Semana apertada?</p>
                <p className="text-xs text-muted-foreground">
                  {busyActive
                    ? `Você está na Semana Corrida (${BUSY_KIND_LABEL[busyAssignment.kind]}). Faça os treinos na ordem, em dias alternados. A dieta acompanha: dia de treino ou de descanso.`
                    : `Seu treinador liberou um plano ${BUSY_KIND_LABEL[busyAssignment.kind]} para semanas corridas. Troque quando precisar e volte quando a rotina normalizar.`}
                </p>
                {busyActive && busyAssignment.payload.note && (
                  <p className="text-xs mt-1 italic text-foreground/80">“{busyAssignment.payload.note}”</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted/50 p-1" role="radiogroup" aria-label="Qual treino usar">
              {([
                { on: false, label: "Rotina normal" },
                { on: true, label: "Semana corrida" },
              ] as const).map((opt) => {
                const selected = busyActive === opt.on;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={setBusyMode.isPending || !!previewAs || selected}
                    onClick={() => setBusyMode.mutate(opt.on, {
                      onSuccess: (on) => toast.success(on ? "Semana Corrida ligada. Bons treinos!" : "De volta à rotina normal."),
                      onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível trocar agora."),
                    })}
                    className={`h-9 rounded-md text-sm font-semibold transition ${selected ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    data-testid={opt.on ? "busy-on" : "busy-off"}
                  >
                    {setBusyMode.isPending && !selected ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : opt.label}
                  </button>
                );
              })}
            </div>
            {busyActive && trainedYesterday(busySessions, new Date()) && (
              <p className="text-[11px] text-muted-foreground" data-testid="busy-trained-yesterday">
                Você treinou ontem: hoje pode ser descanso. Se for treinar, o próximo treino já está separado abaixo.
              </p>
            )}
          </div>
        )}

        {/* Atalho no TOPO: antes o "Iniciar" ficava no fim do treino aberto,
            depois de guia, estratégia, diretriz, progressão e exercícios. */}
        {todayIndex >= 0 && workouts[todayIndex] && (
          <button
            type="button"
            onClick={() => handleStartWorkout(todayWorkoutKey as string)}
            className="w-full flex items-center gap-3 rounded-xl bg-primary text-primary-foreground px-4 py-4 text-left shadow-sm active:scale-[0.99] transition-transform"
          >
            <span className="w-11 h-11 rounded-full bg-primary-foreground/15 flex items-center justify-center shrink-0">
              <Play className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-base font-bold">{busyActive ? "Iniciar próximo treino" : "Iniciar treino de hoje"}</span>
              <span className="block text-sm opacity-90 truncate">
                {busyActive ? `Semana corrida ${String.fromCharCode(65 + todayIndex)}` : `Treino ${String.fromCharCode(65 + todayIndex)}`} · {(workouts[todayIndex] as { focus?: string })?.focus || "Geral"}
                {(workouts[todayIndex] as { __inverted?: boolean })?.__inverted ? " · ordem invertida" : ""}
              </span>
            </span>
          </button>
        )}
        {todayIsRest && workouts.length > 0 && (
          <p className="text-sm text-muted-foreground bg-muted/40 rounded-xl px-4 py-3">
            Hoje está marcado como descanso. Se for treinar mesmo assim, escolha o treino abaixo e toque em "Iniciar".
          </p>
        )}

        {/* Com periodização, o guia unificado fica na faixa da semana. */}
        {!(periodizationEnabled && weeks.length > 0) && (
          <div className="flex justify-end -mb-2">
            <WorkoutGuideDrawer />
          </div>
        )}

        <WorkoutStrategyHeader
          payload={effectivePayload}
          studentName={(studentProfile as any)?.full_name ?? undefined}
          periodizationEnabled={periodizationEnabled}
          weeks={weeks}
          currentWeek={currentWeek}
          onOpenMobility={(exercises) => {
            setMobilityDrawerExercises(exercises);
            setMobilityDrawerOpen(true);
          }}
        />

        {workouts.length > 0 && (
          <LoadProgressionDrawer
            userId={userId}
            workouts={workouts}
            periodizationEnabled={periodizationEnabled}
            currentWeek={currentWeek}
            viewedWeek={viewedWeek}
            todayWorkoutKey={todayWorkoutKey}
          />
        )}

        {/* Se periodização ativa → usa WorkoutPeriodizationView (sem allowEdit) */}
        {/* Se periodização inativa → renderiza accordion diretamente, sem painel de coach */}
        {periodizationEnabled ? (
          <WorkoutPeriodizationView
            workouts={workouts as any}
            periodization={effectivePeriodization}
            onStartWorkout={handleStartWorkout}
            allowEdit={false}
            initialWeek={currentWeek}
            selectedWeek={viewedWeek}
            onActiveWeekChange={(week) => setManualWeek(week === currentWeek ? null : week)}
            renderLegacy={() => workoutAccordion}
          />
        ) : (
          workoutAccordion
        )}

        {/* Aeróbicos não vinculados a treino */}
        {Array.isArray(safePayload?.cardio) &&
          safePayload.cardio.filter((c: any) => !(c.workoutKey && c.associationType === "workout")).length > 0 && (
            <div className="space-y-3">
              <h2 className="font-bold text-sm text-foreground flex items-center gap-2 px-1">
                <Activity className="w-4 h-4 text-primary" /> Aeróbico Prescrito
              </h2>
              {safePayload.cardio
                .filter((c: any) => !(c.workoutKey && c.associationType === "workout"))
                .map((c: any, i: number) => (
                  <Card key={i} className="bg-card border border-border rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-bold text-primary">{c.type || "Aeróbico"}</span>
                      {c.duration && <Badge variant="outline" className="text-xs">{c.duration}</Badge>}
                    </div>
                    <div className="flex gap-2 flex-wrap mb-2">
                      {c.intensity && <Badge variant="secondary" className="text-xs">{c.intensity}</Badge>}
                      {c.workoutKey && (
                        <Badge variant="outline" className="text-xs">
                          {c.associationType === "workout"
                            ? `Treino ${c.workoutKey}`
                            : WEEKDAYS_LABEL[c.workoutKey] ?? c.workoutKey}
                        </Badge>
                      )}
                    </div>
                    {c.notes && <p className="text-xs text-muted-foreground italic">{c.notes}</p>}
                  </Card>
                ))}
            </div>
          )}
      </main>

      {showWorkoutMode && workouts.length > 0 && (
        <WorkoutMode
          workouts={workouts as any}
          userId={userId}
          coachId={(planData as any)?.coach_id ?? undefined}
          coachName={(coachProfile as any)?.full_name ?? undefined}
          teamName={(coachProfile as any)?.team_name ?? undefined}
          studentName={(studentProfile as any)?.full_name ?? undefined}
          initialDay={workoutModeDay}
          initialWeek={workoutModeWeek}
          periodization={effectivePeriodization}
          onClose={() => { setShowWorkoutMode(false); setWorkoutModeDay(undefined); }}
        />
      )}

      <Sheet open={showHistory} onOpenChange={setShowHistory}>
        <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto">
          <SheetHeader className="mb-4">
            <SheetTitle>Histórico de Treinos</SheetTitle>
          </SheetHeader>
          <WorkoutHistory userId={userId} periodizationKey={currentPeriodizationKey} />
        </SheetContent>
      </Sheet>

      {/* Modal/Drawer "Mobilidade sugerida" — aberto pelo link sutil no
          header do card de treino (WorkoutStrategyHeader). Mostra APENAS os
          exercícios de mobilidade do treino de hoje (já filtrados pelo
          header ao montar `mobilityDrawerExercises`); a lista de exercícios
          do treino principal, logo acima, já exclui esses itens — sem
          duplicação. Drawer no mobile / Dialog no desktop, mesmo padrão de
          ExerciseVideoSheet.tsx usado em WorkoutMode.tsx. */}
      <MobilitySuggestedDrawer
        open={mobilityDrawerOpen}
        onOpenChange={setMobilityDrawerOpen}
        exercises={mobilityDrawerExercises}
      />
    </div>
  );
}
