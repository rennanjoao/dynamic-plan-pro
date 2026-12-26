import { ProtocolBuilderSkeleton, SectionSkeleton, StudentListSkeleton } from "@/components/coach/CoachSkeletons";
import { ElitePrimeLogo } from "@/components/shared/ElitePrimeLogo";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
/**
 * CoachDashboard.tsx — Painel completo do Coach
 *
 * REFATORAÇÃO Tarefa 8: componentes internos extraídos para
 * `src/components/coach/dashboard/`. Este arquivo agora orquestra
 * apenas roteamento, tabs, listagem de alunos e diálogos.
 */

import { useState, useEffect, useRef, useCallback, lazy, Suspense, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  useCoachStudentsPaged, useCoachStudentsLite,
  type StudentListFilter, type StudentListSort, type StudentStatus,
} from "@/hooks/useCoachStudents";
import {
  AlertTriangle, CheckCircle2, Search, Filter, Users,
  ArrowLeft, Loader2, DollarSign, User, LogOut, Activity, Sparkles, UserPlus, MessageSquareReply,
  CalendarClock, ChevronLeft, ChevronRight, ArrowUpDown, GripVertical, BookmarkCheck,
} from "lucide-react";
import CoachNotificationBell from "@/components/coach/CoachNotificationBell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";

// Subcomponentes extraídos
import { StatCard, useCoachId } from "@/components/coach/dashboard/dashboardUtils";
import { sb } from "@/integrations/supabase/untyped";
import { StudentRow } from "@/components/coach/dashboard/StudentRow";
import { PriorityQueuePanel } from "@/components/coach/dashboard/PriorityQueuePanel";
import { StudentFeedbackConfigDialog } from "@/components/coach/dashboard/StudentFeedbackConfigDialog";
import { StudentProfileSheet, type StudentProfileTab } from "@/components/coach/dashboard/StudentProfileSheet";
import { BadgeLegend } from "@/components/coach/dashboard/BadgeLegend";
import { FinancesTab } from "@/components/coach/dashboard/FinancesTab";
import { PartnersTab } from "@/components/coach/dashboard/PartnersTab";
import { ProfileDialog } from "@/components/coach/dashboard/ProfileDialog";
import { usePlatformBilling, worstPlatformStatus } from "@/hooks/usePlatformBilling";
import { PrivacyProvider, PrivacyToggle, Private } from "@/components/coach/PrivacyMode";
import { coachSignature, useOwnCoachIdentity } from "@/hooks/useCoachIdentity";
import { InviteDialog } from "@/components/coach/dashboard/InviteDialog";
import { OrganizeStudentsDialog } from "@/components/coach/dashboard/OrganizeStudentsDialog";
import { PauseStudentDialog } from "@/components/coach/dashboard/PauseStudentDialog";

const SORT_STORAGE_KEY = "coach_student_sort";
/** Painel novo, em conferência (só admin). */
const NEXT_PANEL_KEY = "coach_panel_next";
function readNextPanel(): boolean {
  try { return localStorage.getItem(NEXT_PANEL_KEY) === "1"; } catch { return false; }
}
function readSort(): StudentListSort {
  try { return localStorage.getItem(SORT_STORAGE_KEY) === "manual" ? "manual" : "priority"; } catch { return "priority"; }
}
import { BusyWeekManager } from "@/components/coach/busy-week/BusyWeekManager";
import CoachHomeTop, { CoachFilterChips } from "@/components/coach/dashboard/next/CoachHomeTop";
import "@/components/coach/dashboard/next/coach.css";
import { ExerciseDefaultsDialog } from "@/components/coach/ExerciseDefaultsDialog";

const ProtocolBuilder = lazyWithRetry(() => import("@/components/coach/ProtocolBuilder"));
const CheckinFeedbackPanel = lazyWithRetry(() => import("@/components/coach/CheckinFeedbackPanel"));
const StudentWorkoutAnalytics = lazyWithRetry(() => import("@/components/coach/StudentWorkoutAnalytics"));

type CoachView = "list" | "protocol";

/**
 * Altura do cabeçalho fixo da tela de edição (protocolo). É exposta como a
 * variável CSS --coach-header-h para que elementos "sticky" dentro do builder
 * (ex.: barra de macros da dieta) grudem ABAIXO dele em vez de cobri-lo.
 */
const EDIT_HEADER_PX = 65;

function CoachDashboardInner() {
  const coachId = useCoachId();
  const ownIdentity = useOwnCoachIdentity(coachId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StudentListFilter>("all");
  const [sort, setSortState] = useState<StudentListSort>(readSort);
  const setSort = (v: StudentListSort) => {
    setSortState(v);
    try { localStorage.setItem(SORT_STORAGE_KEY, v); } catch { /* sem armazenamento */ }
  };
  const [organizeOpen, setOrganizeOpen] = useState(false);

  /** Pausa/retoma: fica no painel, fora do radar de alertas e sem análise automática de IA. */
  const setPaused = async (st: StudentStatus, paused: boolean, reason?: string) => {
    const { error } = await sb.rpc("set_student_paused", { p_student_id: st.id, p_paused: paused, p_reason: reason ?? null });
    if (error) { toast.error(paused ? "Não foi possível pausar o aluno." : "Não foi possível retomar o aluno."); return; }
    setPauseTarget(null);
    qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("coach-students") });
    qc.invalidateQueries({ queryKey: ["coach-priority-queue"] });
    toast.success(paused ? `${st.name} pausado. Saiu do radar de alertas.` : `${st.name} voltou ao radar.`);
  };
  const [view, setView] = useState<CoachView>("list");
  const [selectedStudent, setSelectedStudent] = useState<StudentStatus | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [unlinkTarget, setUnlinkTarget] = useState<StudentStatus | null>(null);
  const [pauseTarget, setPauseTarget] = useState<StudentStatus | null>(null);
  // Ficha do aluno (abas Resumo · Check-ins · Evolução · Postura · Treinos · Protocolo · Anamnese).
  const [profileStudent, setProfileStudent] = useState<StudentStatus | null>(null);
  const [profileTab, setProfileTab] = useState<StudentProfileTab>("resumo");
  const [latestFbStudent, setLatestFbStudent] = useState<StudentStatus | null>(null);
  // Check-in específico a abrir no painel (null = o pendente mais antigo).
  const [feedbackCheckinId, setFeedbackCheckinId] = useState<string | null>(null);
  const [settingsStudent, setSettingsStudent] = useState<StudentStatus | null>(null);
  const [studentPage, setStudentPage] = useState(0);
  const STUDENTS_PER_PAGE = 20;
  const [activeTab, setActiveTab] = useState<"students" | "finances" | "treinos" | "parcerias">("students");
  const [busyWeekOpen, setBusyWeekOpen] = useState(false);
  const [defaultsOpen, setDefaultsOpen] = useState(false);
  const [treinoSearch, setTreinoSearch] = useState("");
  const qc = useQueryClient();

  const [nextOn, setNextOn] = useState(readNextPanel);
  const { data: canSeeNext } = useQuery({
    queryKey: ["coach-next-panel-access", coachId],
    enabled: !!coachId,
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await supabase.rpc("has_role", { _user_id: coachId as string, _role: "admin" });
      return !!data;
    },
  });
  const showNext = !!canSeeNext && nextOn;
  const toggleNext = () => {
    setNextOn(!nextOn);
    try { localStorage.setItem(NEXT_PANEL_KEY, nextOn ? "0" : "1"); } catch { /* sem armazenamento */ }
  };

  const { data: coachProfile } = useQuery({
    queryKey: ["coach-profile", coachId],
    enabled: !!coachId,
    queryFn: async () => {
      const { data } = await sb.from("profiles").select("feedback_interval_days, billing_alert_days").eq("user_id", coachId).maybeSingle();
      return data;
    },
  });

  const feedbackIntervalDays: number = (coachProfile as any)?.feedback_interval_days ?? 7;

  const {
    students: pagedStudents,
    awaitingQueue,
    filteredAll,
    manualOrderedAll,
    filteredCount,
    stats,
    isLoading,
  } = useCoachStudentsPaged(coachId, feedbackIntervalDays, {
    page: studentPage,
    pageSize: STUDENTS_PER_PAGE,
    search,
    filter,
    sort,
  });

  const totalPages = Math.max(1, Math.ceil(filteredCount / STUDENTS_PER_PAGE));
  const safePage = Math.min(studentPage, totalPages - 1);

  useEffect(() => { setStudentPage(0); }, [search, filter, sort]);

  const { data: allStudents = [] } = useCoachStudentsLite(coachId);
  const { data: platformCharges = [] } = usePlatformBilling(coachId);
  const platformStatus = worstPlatformStatus(platformCharges);

  // ─── Fila do "Próximo aluno" (Pacote C da auditoria) ─────────────────────
  // Ao abrir um protocolo, a fila é a lista como está na tela (busca e filtro,
  // todas as páginas). "Aplicar a vários alunos" troca a fila pelos alunos
  // que receberam o rascunho. Trocar de aluno passa pelo guarda do construtor
  // (grava o rascunho pendente; pergunta se a Semana corrida não foi salva).
  const [queue, setQueue] = useState<StudentStatus[]>([]);
  const leaveGuardRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerLeaveGuard = useCallback((guard: (() => Promise<boolean>) | null) => { leaveGuardRef.current = guard; }, []);
  const canLeaveProtocol = async () => (leaveGuardRef.current ? leaveGuardRef.current() : true);

  const goBack = async () => {
    if (!(await canLeaveProtocol())) return;
    setView("list");
    setSelectedStudent(null);
  };
  const goToStudent = async (st: StudentStatus) => {
    if (!(await canLeaveProtocol())) return;
    setSelectedStudent(st);
    window.scrollTo({ top: 0 });
  };

  const openProfile = (st: StudentStatus, tab: StudentProfileTab = "resumo") => {
    setProfileTab(tab);
    setProfileStudent(st);
  };
  const openFeedback = (st: StudentStatus, checkinId?: string) => {
    setFeedbackCheckinId(checkinId ?? null);
    setLatestFbStudent(st);
  };
  const openProtocol = (st: StudentStatus) => {
    setProfileStudent(null);
    setQueue(filteredAll.some((s) => s.id === st.id) ? filteredAll : [st, ...filteredAll]);
    setSelectedStudent(st);
    setView("protocol");
  };
  // Aluno completo da lista (ou o mínimo, vindo da lista leve) a partir do id.
  const studentById = (sid: string): StudentStatus | null => {
    const full = pagedStudents.find((s) => s.id === sid) ?? awaitingQueue.find((s) => s.id === sid);
    if (full) return full;
    const lite = allStudents.find((s) => s.id === sid);
    if (!lite) return null;
    return {
      id: lite.id, name: lite.name, alertLevel: "ok", daysInactive: 0, daysSinceLastFeedback: 0,
      currentWeight: null, lastFeedback: null, awaitingReply: null,
    } as unknown as StudentStatus;
  };
  const openQueue = (ids: string[]) => {
    const list = ids.map((id) => studentById(id)).filter((x): x is StudentStatus => !!x);
    if (!list.length) return;
    setQueue(list);
    void goToStudent(list[0]);
  };
  // "Começar": mesmo caminho do "Responder" (abre o protocolo), com as setas passando por quem espera.
  const openAwaitingQueue = () => {
    if (!awaitingQueue[0]) return;
    openProtocol(awaitingQueue[0]);
    setQueue(awaitingQueue);
  };
  // Próximo da fila "aguardando resposta" (fora o aluno aberto agora).
  const nextAwaiting = latestFbStudent
    ? awaitingQueue.find((s) => s.id !== latestFbStudent.id) ?? null
    : null;

  const confirmUnlink = async () => {
    if (!unlinkTarget) return;
    try {
      const { error } = await supabase.from("coach_students").update({ status: "inactive" }).eq("coach_id", coachId).eq("student_id", unlinkTarget.id);
      if (error) throw error;
      const refresh = () => qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("coach-students") });
      refresh();
      const target = unlinkTarget;
      // Clique errado: dá para desfazer por alguns segundos (o banco aceita a
      // reativação pelo próprio coach até 10 min — migration 0007).
      toast.success(`${target.name || "Aluno"} desvinculado`, {
        duration: 10000,
        action: {
          label: "Desfazer",
          onClick: async () => {
            const { error: undoErr } = await supabase
              .from("coach_students").update({ status: "active" })
              .eq("coach_id", coachId).eq("student_id", target.id);
            if (undoErr) { toast.error("Não foi possível desfazer. Peça ao admin para reativar o vínculo."); return; }
            refresh();
            toast.success("Vínculo restaurado");
          },
        },
      });
      setUnlinkTarget(null);
    } catch (e) {
      toast.error("Erro ao desvincular: " + (e instanceof Error ? e.message : "erro desconhecido"));
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.warn("[handleLogout] Falha ao encerrar sessão no servidor:", e);
    } finally {
      window.location.href = "/auth";
    }
  };

  if (view !== "list" && selectedStudent) {
    return (
      <div
        className="min-h-screen bg-background"
        style={{ "--coach-header-h": `${EDIT_HEADER_PX}px` } as CSSProperties}
      >
        <header className="bg-card border-b border-border sticky top-0 z-10" style={{ height: EDIT_HEADER_PX }}>
          <div className="max-w-4xl mx-auto px-4 h-full flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => void goBack()} aria-label="Voltar à lista de alunos"><ArrowLeft className="w-4 h-4" /></Button>
            <h1 className="text-sm font-bold text-foreground truncate min-w-0 flex-1">
              {view === "protocol" ? "Protocolo" : ""} — <Private>{selectedStudent.name || "Aluno"}</Private>
            </h1>
            {(() => {
              const idx = queue.findIndex((q) => q.id === selectedStudent.id);
              if (queue.length < 2 || idx < 0) return null;
              const prev = idx > 0 ? queue[idx - 1] : null;
              const next = idx < queue.length - 1 ? queue[idx + 1] : null;
              return (
                <div className="flex items-center gap-1 shrink-0" data-testid="student-queue-nav">
                  <Button
                    variant="outline" size="sm" className="h-8 px-2"
                    disabled={!prev} onClick={() => prev && void goToStudent(prev)}
                    aria-label="Aluno anterior" title={prev ? `Anterior: ${prev.name}` : undefined}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <span className="text-xs text-muted-foreground tabular-nums px-1">{idx + 1}/{queue.length}</span>
                  <Button
                    size="sm" className="h-8 px-2 sm:px-3 gap-1"
                    disabled={!next} onClick={() => next && void goToStudent(next)}
                    data-testid="next-student"
                  >
                    <span className="sm:hidden">Próx.</span>
                    <span className="hidden sm:inline">Próximo{next ? ":" : ""}</span>
                    {next && <span className="hidden sm:inline max-w-[140px] truncate"><Private>{next.name}</Private></span>}
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              );
            })()}
          </div>
        </header>
        <main className="max-w-4xl mx-auto px-4 py-6">
          <Suspense fallback={view === "protocol" ? <ProtocolBuilderSkeleton /> : <SectionSkeleton />}>
            {view === "protocol" && (
              <ProtocolBuilder
                key={selectedStudent.id}
                studentId={selectedStudent.id}
                studentName={selectedStudent.name}
                registerLeaveGuard={registerLeaveGuard}
                onOpenQueue={openQueue}
              />
            )}
          </Suspense>
        </main>
      </div>
    );
  }

  const priorityPanel = coachId && (
    <PriorityQueuePanel
      title={showNext ? "Alertas de atenção e fadiga" : undefined}
      coachId={coachId}
      students={allStudents}
      onSelectStudent={(sid, source) => {
        // Cobrança em atraso não é assunto de check-in: leva o coach
        // direto para a aba Financeiro.
        if (source === "payment_overdue") { setActiveTab("finances"); return; }
        // Tanto 'fatigue' quanto 'checkin_urgent' são sobre o check-in
        // do aluno → abre direto o mesmo painel de feedback usado na
        // StudentRow ("Último check-in").
        const st = allStudents.find((s) => s.id === sid);
        if (!st) return;
        const full = pagedStudents.find((s) => s.id === sid);
        openFeedback(
          full ?? ({
            id: st.id, name: st.name, alertLevel: "ok", daysInactive: 0,
            daysSinceLastFeedback: 0, currentWeight: null, lastFeedback: null,
          } as any)
        );
      }}
    />
  );

  // A fila do painel novo vem sem objetivo/peso; usa a linha completa quando ela está na página.
  const withDetails = (st: StudentStatus) => pagedStudents.find((s) => s.id === st.id) ?? st;
  const width = showNext ? "max-w-4xl epc-wide" : "max-w-4xl";

  return (
    <div className={`min-h-screen bg-background${showNext ? " epc" : ""}`}>
      <header className={`bg-card border-b border-border sticky top-0 z-10${showNext ? " epc-header backdrop-blur" : ""}`}>
        <div className={`${width} mx-auto px-4 py-4 flex items-center justify-between gap-3 flex-wrap`}>
          <div className="flex items-center gap-4">
            <ElitePrimeLogo variant="compact" signature={ownIdentity.cref ? `CREF ${ownIdentity.cref.replace(/^CREF\s*/i, "")}` : null} className="hidden sm:flex" />
            <div>
              <h1 className="text-xl font-serif font-semibold text-foreground">Central de Prescrição · Elite Prime</h1>
              {ownIdentity.known && (
                <p className="text-[11px] uppercase tracking-[0.18em] text-primary">{coachSignature(ownIdentity)}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {canSeeNext && (
              <Button variant="outline" size="sm" onClick={toggleNext} className="h-9" data-testid="toggle-next-panel">
                <span className="sm:hidden">{showNext ? "Atual" : "Novo"}</span>
                <span className="hidden sm:inline">Painel {showNext ? "atual" : "novo"}</span>
              </Button>
            )}
            <CoachNotificationBell
              onOpenStudent={(sid, target) => {
                const st = studentById(sid);
                if (!st) return;
                if (target === "checkin") openFeedback(st);
                else openProfile(st, "anamnese");
              }}
            />
            <PrivacyToggle />
            <Button variant="ghost" size="sm" onClick={handleLogout} className="text-muted-foreground hover:text-destructive h-9">
              <LogOut className="w-4 h-4 mr-1.5" /> Sair
            </Button>
            {stats.critical > 0 && (
              <div className="hidden sm:flex items-center gap-1.5 bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold px-2.5 py-1.5 rounded-lg">
                <AlertTriangle className="w-3.5 h-3.5" />
                {stats.critical} crítico{stats.critical > 1 ? "s" : ""}
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => setShowProfile(true)} className="gap-1.5">
              <User className="w-3.5 h-3.5" /> Perfil
              {platformStatus && (
                <span
                  title={platformStatus === "blocked" ? "Assinatura da plataforma bloqueada" : "Assinatura da plataforma pendente"}
                  className={`ml-1 w-2 h-2 rounded-full ${platformStatus === "blocked" ? "bg-destructive" : "bg-warning"}`}
                />
              )}
            </Button>
          </div>
        </div>
      </header>

      <main className={`${width} mx-auto px-4 py-6 space-y-6`}>
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "students" | "finances" | "treinos" | "parcerias")} className="space-y-4">
          <TabsList className={`grid w-full grid-cols-4${showNext ? " epc-tablist" : ""}`}>
            <TabsTrigger value="students" className="gap-1.5 text-xs sm:text-sm"><Users className="w-3.5 h-3.5" /> Alunos</TabsTrigger>
            <TabsTrigger value="finances" className="gap-1.5 text-xs sm:text-sm"><DollarSign className="w-3.5 h-3.5" /> Financeiro</TabsTrigger>
            <TabsTrigger value="treinos" className="gap-1.5 text-xs sm:text-sm"><Activity className="w-3.5 h-3.5" /> Treinos</TabsTrigger>
            <TabsTrigger value="parcerias" className="gap-1.5 text-xs sm:text-sm"><Sparkles className="w-3.5 h-3.5" /> Parcerias</TabsTrigger>
          </TabsList>

          <TabsContent value="students" className="space-y-4">
            {showNext ? (
              <CoachHomeTop
                loading={isLoading}
                stats={stats}
                onFilter={(f) => {
                  setFilter(f);
                  document.getElementById("coach-list")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                awaiting={awaitingQueue}
                students={manualOrderedAll}
                onReply={(st) => openProtocol(withDetails(st))}
                onStart={openAwaitingQueue}
                onOpen={(st) => openProfile(withDetails(st))}
                onSnooze={(st) => setSettingsStudent(withDetails(st))}
                onInvite={() => setInviteOpen(true)}
                onBusyWeek={() => setBusyWeekOpen(true)}
                onDefaults={() => setDefaultsOpen(true)}
                canInvite={!!coachId}
                priority={priorityPanel}
              />
            ) : (
              <>
                {stats.awaitingReply > 0 && (
                  <div
                    data-testid="awaiting-reply-banner"
                    className="flex items-center gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3"
                  >
                    <MessageSquareReply className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <button
                      type="button"
                      onClick={() => setFilter(filter === "awaiting_reply" ? "all" : "awaiting_reply")}
                      className="flex-1 text-left text-sm"
                    >
                      <strong className="text-amber-800 dark:text-amber-300">
                        {stats.awaitingReply} aluno{stats.awaitingReply > 1 ? "s" : ""} esperando sua resposta
                      </strong>
                      <span className="block text-xs text-muted-foreground underline-offset-2 hover:underline">
                        {filter === "awaiting_reply" ? "Mostrando só eles, do que espera há mais tempo · ver todos" : "Ver só eles, do que espera há mais tempo"}
                      </span>
                    </button>
                    {awaitingQueue[0] && (
                      <Button
                        size="sm"
                        className="shrink-0 bg-amber-500 hover:bg-amber-600 text-white"
                        onClick={() => openAwaitingQueue()}
                        data-testid="awaiting-start"
                      >
                        Começar
                      </Button>
                    )}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <StatCard label="Total de alunos"   value={stats.total}    icon={<Users className="w-4 h-4" />}        accent="#3B82F6" />
                  <StatCard label="Em alerta crítico" value={stats.critical} icon={<AlertTriangle className="w-4 h-4" />} accent="#EF4444" />
                  <StatCard label="Precisam atenção"  value={stats.warning}  icon={<AlertTriangle className="w-4 h-4" />} accent="#F59E0B" />
                  <StatCard label="Em dia"            value={stats.ok}       icon={<CheckCircle2 className="w-4 h-4" />}  accent="#10B981" />
                </div>

                {priorityPanel}
              </>
            )}

            {showNext && (
              <div id="coach-list" className="epc-list-head">
                <h2>Todos os alunos</h2>
                <CoachFilterChips stats={stats} filter={filter} loading={isLoading} onFilter={setFilter} />
              </div>
            )}

            <div className="flex gap-3 flex-wrap">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar aluno..." className="pl-8 h-9 text-sm" />
              </div>
              {!showNext && <Select value={filter} onValueChange={(v) => setFilter(v as StudentListFilter)}>
                <SelectTrigger className="w-44 h-9 text-sm" data-testid="student-filter">
                  <Filter className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                  <SelectValue placeholder="Filtrar" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="awaiting_reply">Esperando minha resposta</SelectItem>
                  <SelectItem value="bad_signal">Sinal ruim no check-in</SelectItem>
                  <SelectItem value="critical">Crítico</SelectItem>
                  <SelectItem value="warning">Atenção</SelectItem>
                  <SelectItem value="ok">Em dia</SelectItem>
                  <SelectItem value="paused">Pausados{stats.paused ? ` (${stats.paused})` : ""}</SelectItem>
                </SelectContent>
              </Select>}
              <Select value={sort} onValueChange={(v) => setSort(v as StudentListSort)}>
                <SelectTrigger className="w-40 h-9 text-sm" aria-label="Ordem da lista">
                  <ArrowUpDown className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="priority">Prioridade</SelectItem>
                  <SelectItem value="manual">Minha ordem</SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" variant="outline" className="h-9 gap-1.5" onClick={() => setOrganizeOpen(true)} disabled={stats.total === 0}>
                <GripVertical className="w-4 h-4" /> Organizar
              </Button>
              <BadgeLegend />
              {!showNext && <Button size="sm" onClick={() => setInviteOpen(true)} className="h-9 gap-1.5" disabled={!coachId}>
                <UserPlus className="w-4 h-4" /> Convidar
              </Button>}
              <Button
                size="sm"
                variant="outline"
                onClick={() => qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("coach-students") })}
                className="h-9"
                title="Atualizar lista"
              >
                Atualizar
              </Button>
            </div>

            {isLoading ? (
              <StudentListSkeleton />
            ) : filteredCount === 0 ? (
              <div className="text-center py-12">
                <Users className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  {stats.total === 0 ? "Nenhum aluno vinculado ainda." : "Nenhum aluno encontrado com os filtros atuais."}
                </p>
                {stats.total === 0 && coachId && (
                  <Button className="mt-4 gap-1.5" onClick={() => setInviteOpen(true)}>
                    <UserPlus className="w-4 h-4" /> Convidar meu primeiro aluno
                  </Button>
                )}
              </div>
            ) : (
              <div className={showNext ? "epc-list" : "space-y-2"}>
                {pagedStudents.map((s) => (
                  <StudentRow key={s.id} student={s}
                    onOpenProfile={openProfile}
                    onProtocol={openProtocol}
                    onUnlink={setUnlinkTarget}
                    onLatestFeedback={(st) => (st.awaitingReply ? openProtocol(st) : openFeedback(st))}
                    onTogglePause={(st) => (st.pausedAt ? void setPaused(st, false) : setPauseTarget(st))}
                    onSnooze={(st) => setSettingsStudent(st)}
                  />
                ))}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between pt-3">
                    <Button size="sm" variant="outline" disabled={safePage <= 0} onClick={() => setStudentPage((p) => Math.max(0, p - 1))}>← Anterior</Button>
                    <p className="text-xs text-muted-foreground">Página {safePage + 1} de {totalPages}</p>
                    <Button size="sm" variant="outline" disabled={safePage >= totalPages - 1} onClick={() => setStudentPage((p) => p + 1)}>Próxima →</Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          <TabsContent value="finances">
            {coachId && <FinancesTab coachId={coachId} students={allStudents} />}
          </TabsContent>

          <TabsContent value="parcerias">
            <PartnersTab coachId={coachId} />
          </TabsContent>

          <TabsContent value="treinos" className="space-y-4">
            <button
              type="button"
              onClick={() => setBusyWeekOpen(true)}
              className="w-full flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-left hover:bg-primary/10 transition"
              data-testid="open-busy-week"
            >
              <CalendarClock className="w-5 h-5 text-primary shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold">Semana Corrida</span>
                <span className="block text-xs text-muted-foreground">Full Body ou Upper/Lower para semanas apertadas — monte e ative para várias alunas.</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => setDefaultsOpen(true)}
              className="w-full flex items-center gap-3 rounded-xl border border-border/60 bg-card/40 px-4 py-3 text-left hover:bg-muted/40 transition"
              data-testid="open-exercise-defaults-dashboard"
            >
              <BookmarkCheck className="w-5 h-5 text-primary shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold">Minhas observações e áudios padrão</span>
                <span className="block text-xs text-muted-foreground">O que vem pronto ao adicionar cada exercício. Edite, grave o áudio e aplique aos treinos ativos.</span>
              </span>
            </button>
            {allStudents.length > 8 && (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  value={treinoSearch}
                  onChange={(e) => setTreinoSearch(e.target.value)}
                  placeholder="Buscar aluno..."
                  className="pl-8 h-9 text-sm"
                />
              </div>
            )}
            <div className="flex gap-2 flex-wrap">
              {(() => {
                const norm = (v: string) => (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                const q = norm(treinoSearch.trim());
                const list = q ? allStudents.filter((s) => norm(s.name || "").includes(q)) : allStudents;
                return list.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedStudent(allStudents.find((st) => st.id === s.id) ? { id: s.id, name: s.name, alertLevel: "ok", daysInactive: 0, daysSinceLastFeedback: 999, currentWeight: undefined, lastWeightDate: undefined } as any : null)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border transition"
                  style={
                    selectedStudent?.id === s.id
                      ? { background: "hsl(var(--primary) / 0.15)", borderColor: "hsl(var(--primary) / 0.5)", color: "hsl(var(--primary))" }
                      : { background: "transparent", borderColor: "hsl(var(--border))", color: "hsl(var(--muted-foreground))" }
                  }
                >
                  <Private>{s.name}</Private>
                </button>
                ));
              })()}
            </div>
            {selectedStudent && coachId ? (
              <Suspense fallback={<div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>}>
                <StudentWorkoutAnalytics
                  studentId={selectedStudent.id}
                  studentName={selectedStudent.name}
                  coachId={coachId}
                />
              </Suspense>
            ) : (
              <div className="text-center py-12 text-sm text-muted-foreground">
                <Activity className="w-8 h-8 mx-auto mb-3 opacity-30" />
                {allStudents.length === 0
                  ? "Nenhum aluno vinculado ainda."
                  : "Selecione um aluno acima para ver os dados de treino."}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {defaultsOpen && (
          <ExerciseDefaultsDialog open={defaultsOpen} onOpenChange={setDefaultsOpen} coachId={coachId} />
        )}
        {busyWeekOpen && (
          <BusyWeekManager open={busyWeekOpen} onOpenChange={setBusyWeekOpen} coachId={coachId} />
        )}
        <PauseStudentDialog
          open={!!pauseTarget}
          onOpenChange={(o) => { if (!o) setPauseTarget(null); }}
          studentName={pauseTarget?.name ?? "aluno"}
          onConfirm={async (reason) => { if (pauseTarget) await setPaused(pauseTarget, true, reason); }}
        />
        <OrganizeStudentsDialog
          open={organizeOpen}
          onOpenChange={setOrganizeOpen}
          students={manualOrderedAll.map((s) => ({ id: s.id, name: s.name }))}
          onSaved={() => {
            setSort("manual");
            qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("coach-students") });
          }}
        />
        {coachId && (
          <InviteDialog
            open={inviteOpen}
            onOpenChange={setInviteOpen}
            coachId={coachId}
            coachName={ownIdentity.known ? ownIdentity.name : undefined}
          />
        )}
        {coachId && (
          <ProfileDialog
            coachId={coachId}
            open={showProfile}
            onClose={() => setShowProfile(false)}
            platformStatus={platformStatus}
            platformCharges={platformCharges}
            onOpenFinances={() => setActiveTab("finances")}
          />
        )}

        <AlertDialog open={!!unlinkTarget} onOpenChange={(o) => !o && setUnlinkTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Desvincular aluno?</AlertDialogTitle>
              <AlertDialogDescription>Você deixa de ver a anamnese, os check-ins e as fotos de <Private>{unlinkTarget?.name}</Private>. Logo depois dá para desfazer por alguns minutos; passado isso, só o admin reativa o vínculo.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={confirmUnlink} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Desvincular</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <StudentProfileSheet
          // Mantém a ficha sincronizada com a lista (ex.: selo "Responder" some depois de responder).
          student={profileStudent ? (pagedStudents.find((s) => s.id === profileStudent.id) ?? profileStudent) : null}
          open={!!profileStudent}
          onClose={() => setProfileStudent(null)}
          coachId={coachId}
          initialTab={profileTab}
          onReply={(st, checkinId) => (checkinId ? openFeedback(st, checkinId) : openProtocol(st))}
          onEditProtocol={openProtocol}
          onConfigure={(st) => setSettingsStudent(st)}
        />

        <Suspense fallback={null}>
          <CheckinFeedbackPanel
            student={latestFbStudent}
            open={!!latestFbStudent}
            initialCheckinId={feedbackCheckinId}
            onClose={() => { setLatestFbStudent(null); setFeedbackCheckinId(null); }}
            nextStudent={nextAwaiting}
            onOpenNext={(next) => { setFeedbackCheckinId(null); setLatestFbStudent(next); }}
          />
        </Suspense>

        <StudentFeedbackConfigDialog
          student={settingsStudent}
          coachId={coachId}
          open={!!settingsStudent}
          onClose={() => setSettingsStudent(null)}
          onSaved={() => qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("coach-students") })}
        />
      </main>
    </div>
  );
}

// Modo Privacidade envolve todo o painel do coach (inclui diálogos em portal).
export default function CoachDashboard() {
  return (
    <PrivacyProvider>
      <CoachDashboardInner />
    </PrivacyProvider>
  );
}
