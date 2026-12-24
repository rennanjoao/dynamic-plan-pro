import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sb } from "@/integrations/supabase/untyped";
import type { Goal } from "@/utils/macros";
import { getClinicalSignal, type ClinicalSignal } from "@/lib/checkInSchema";
import type { CoachInsightSituacao } from "@/lib/coachInsights";
import { queryKeys } from "@/lib/queryKeys";
import { awaitingReplyByStudent, type AwaitingReply } from "@/lib/coachPending";
import { fetchLastPublishByStudent } from "@/lib/coachPublished";
import { localDateKey } from "@/lib/dateOnly";

export type AlertLevel = "critical" | "warning" | "ok";

/**
 * Filtros da lista do coach. Os três primeiros medem o atraso DO ALUNO;
 * "awaiting_reply" mostra o que falta O COACH responder e "bad_signal" quem
 * deu sinal ruim no último check-in.
 */
export type StudentListFilter = "all" | AlertLevel | "awaiting_reply" | "bad_signal" | "paused";

export interface WeightTrend {
  deltaKg: number | null;
  direction: "up" | "down" | "flat" | null;
  isStagnant: boolean;
}

// Objetivos canônicos gravados em coach_plans.goal (sanitizados pelo goalMap
// em ProtocolBuilder). Qualquer string fora dessa lista é tratada como
// desconhecida — não geramos alerta de estagnação nesse caso.
const CANONICAL_GOALS: Goal[] = ["emagrecer", "manter", "hipertrofia", "recomposicao"];
const STAGNATION_MARGIN_KG = 0.3;

export interface StudentStatus {
  id: string;
  name: string;
  email: string;
  lastFeedback: string | null;
  lastAnamnesis: string | null;
  alertLevel: AlertLevel;
  daysInactive: number;
  daysSinceLastFeedback: number;
  lastWorkout: string | null;
  lastMeal: string | null;
  goal: string;
  currentWeight: number | null;
  targetWeight: number | null;
  feedbackIntervalDays: number;
  warningDays: number;
  criticalDays: number;
  weightTrend: WeightTrend;
  /** Segundo eixo: sinal clínico derivado do conteúdo do último check-in. */
  clinicalSignal: ClinicalSignal | null;
  /** Situação do Radar de Evolução (coach_insights); null se o aluno ainda não tem leitura. */
  insightSituacao: CoachInsightSituacao | null;
  /**
   * true enquanto o ALUNO ainda não abriu nenhum protocolo pela primeira vez
   * (ou o coach nem salvou protocolo ainda) e nunca enviou check-in. Nesse
   * estado o "radar" de feedback não começou a contar, então alertLevel fica
   * forçado em "ok" e a UI mostra "Aguardando abrir plano" em vez de
   * "Em dia"/dias sem feedback.
   */
  awaitingFirstProtocol: boolean;
  /** Check-in(s) do aluno ainda sem resposta do coach; null se está tudo respondido. */
  awaitingReply: AwaitingReply | null;
  /**
   * Plano "só acesso à plataforma": o aluno continua com o app e os check-ins,
   * mas não gera alertas de acompanhamento (atraso, resposta, sinal clínico).
   */
  accessOnly?: boolean;
  /** Posição na "Minha ordem" do coach (arrastar em Organizar); null = sem posição. */
  manualOrder?: number | null;
  /**
   * Pausado pelo coach (pausou a consultoria ou saiu): continua no painel, mas
   * fora do radar de alertas e sem análise automática de IA.
   */
  pausedAt?: string | null;
  pausedReason?: string | null;
  /**
   * Alerta de atraso adiado pelo coach até este dia (AAAA-MM-DD, inclusive).
   * Só vem preenchido enquanto o adiamento vale; passou a data, volta null.
   */
  snoozedUntil?: string | null;
}

export type StudentListSort = "priority" | "manual";

/** Ordem manual do coach: quem tem posição vem primeiro, na posição; o resto por nome. */
export function compareManualOrder(a: Pick<StudentStatus, "manualOrder" | "name">, b: Pick<StudentStatus, "manualOrder" | "name">): number {
  const ax = a.manualOrder ?? Number.POSITIVE_INFINITY;
  const bx = b.manualOrder ?? Number.POSITIVE_INFINITY;
  if (ax !== bx) return ax < bx ? -1 : 1;
  return (a.name || "").localeCompare(b.name || "", "pt-BR");
}

export interface PagedStudentsResult {
  students: StudentStatus[];
  totalCount: number;
  filteredCount: number;
  stats: { total: number; critical: number; warning: number; ok: number; awaitingReply: number; paused: number };
}

function daysSince(dateStr: string | null): number {
  if (!dateStr) return 999;
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86_400_000);
}

function getAlertLevel(
  lastFeedback: string | null,
  warningDays: number,
  criticalDays: number
): AlertLevel {
  const d = daysSince(lastFeedback);
  if (d >= criticalDays) return "critical";
  if (d >= warningDays) return "warning";
  return "ok";
}

// NOTA: a antiga variante full-scan useCoachStudents() foi removida.
// Use useCoachStudentsPaged() para a listagem principal (paginada) ou
// useCoachStudentsLite() para telas que só precisam de id/name/lastAnamnesis.

// ─── Lightweight variant ──────────────────────────────────────────────────
// Usada por telas que só precisam de id/name/lastAnamnesis (ex: aba Finanças).
// Evita o full-scan de check_ins/anamnesis/coach_plans sem .limit() que a
// variante antiga useCoachStudents() fazia a cada carregamento.
export interface StudentLite {
  id: string;
  name: string;
  lastAnamnesis: string | null;
  /** Aluno isento de cobrança — some de totais, alertas e fila de prioridade. */
  isExempt: boolean;
}

export function useCoachStudentsLite(coachId: string | null) {
  return useQuery({
    queryKey: queryKeys.coachStudentsLite(coachId),
    enabled: !!coachId,
    queryFn: async (): Promise<StudentLite[]> => {
      if (!coachId) return [];

      const { data: links } = await supabase
        .from("coach_students")
        .select("student_id, is_exempt")
        .eq("coach_id", coachId)
        .eq("status", "active");

      if (!links || links.length === 0) return [];
      const ids = links.map((l) => l.student_id);
      const exemptById = new Map<string, boolean>(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        links.map((l: any) => [l.student_id, !!l.is_exempt])
      );

      const [{ data: sProfiles }, { data: profiles }, { data: ana }] = await Promise.all([
        supabase.from("student_profiles").select("user_id, full_name").in("user_id", ids),
        supabase.from("profiles").select("user_id, full_name, email").in("user_id", ids),
        supabase
          .from("anamnesis")
          .select("student_id, submitted_at, updated_at")
          .in("student_id", ids)
          .order("updated_at", { ascending: false })
          .limit(ids.length * 3), // teto de segurança — ver nota equivalente em useCoachStudentsPaged
      ]);

      const anaByStudent = new Map<string, { submitted_at: string | null; updated_at: string | null }>();
      ana?.forEach((a) => { if (!anaByStudent.has(a.student_id)) anaByStudent.set(a.student_id, a); });

      return ids.map((sid) => {
        const sp = sProfiles?.find((p) => p.user_id === sid);
        const pp = profiles?.find((p) => p.user_id === sid);
        const a = anaByStudent.get(sid);
        const name =
          sp?.full_name ||
          pp?.full_name ||
          (pp?.email ? pp.email.split("@")[0] : "") ||
          `Aluno ${sid.slice(0, 6)}`;
        return {
          id: sid,
          name,
          lastAnamnesis: a?.submitted_at || a?.updated_at || null,
          isExempt: exemptById.get(sid) ?? false,
        };
      });
    },
  });
}

// ─── Paginated variant ───────────────────────────────────────────────────────
// [FIX] Fase A usa .range() no banco (paginação real). pageSize=60 cobre o
// teto projetado de ~50 alunos/coach numa única página — sem N+1.
//
// [FIX 2] Busca (search) e filtro de status (filter) agora são aplicados
// ANTES da paginação, sobre o conjunto completo de alunos ativos do coach —
// não apenas sobre os 60 já trazidos da página atual. Antes, search/filter
// filtravam em memória os resultados de uma página já fatiada pelo banco,
// o que podia mostrar lista vazia mesmo havendo alunos correspondentes
// fora dessa fatia. Como o teto é ~50-60 alunos/coach, isso não é um
// problema de performance — é só ordem de operações.
export function useCoachStudentsPaged(
  coachId: string | null,
  feedbackIntervalDays: number,
  opts: { page: number; pageSize: number; search?: string; filter?: StudentListFilter; sort?: StudentListSort } = {
    page: 0,
    pageSize: 60, // cobre o teto projetado de 50 alunos/coach em 1 página só
    search: "",
    filter: "all",
  }
) {
  const { page, pageSize, search = "", filter = "all", sort = "priority" } = opts;

  // PHASE A — traz TODOS os alunos ativos do coach (teto ~50-60, então é
  // barato), calcula alertLevel para cada um, aplica search + filter sobre
  // o conjunto completo, e só então pagina o resultado já filtrado.
  const summaryQuery = useQuery({
    queryKey: queryKeys.coachStudentsSummary(coachId, feedbackIntervalDays),
    enabled: !!coachId,
    queryFn: async () => {
      if (!coachId) return { rows: [] as StudentStatus[] };

      const { data: links, error: linksErr } = await supabase
        .from("coach_students")
        .select("student_id, feedback_interval_days, warning_days, critical_days")
        .eq("coach_id", coachId)
        .eq("status", "active");

      if (linksErr) throw linksErr;
      if (!links || links.length === 0) return { rows: [] as StudentStatus[] };
      const ids = links.map((l) => l.student_id);

      // Ordem manual e pausa (colunas novas): se ainda não existirem no banco, a lista segue sem elas.
      const manualOrderBy = new Map<string, number | null>();
      const pauseBy = new Map<string, { at: string; reason: string | null }>();
      try {
        const { data: orderRows, error: orderErr } = await sb
          .from("coach_students")
          .select("student_id, sort_order, paused_at, paused_reason")
          .eq("coach_id", coachId)
          .eq("status", "active");
        const rowsOk = orderErr
          ? (await sb.from("coach_students").select("student_id, sort_order").eq("coach_id", coachId).eq("status", "active")).data
          : orderRows;
        (rowsOk ?? []).forEach((r: { student_id: string; sort_order: number | null; paused_at?: string | null; paused_reason?: string | null }) => {
          manualOrderBy.set(r.student_id, r.sort_order);
          if (r.paused_at) pauseBy.set(r.student_id, { at: r.paused_at, reason: r.paused_reason ?? null });
        });
      } catch { /* sem ordem manual nem pausa */ }

      // Adiar alerta (coluna nova): se ainda não existir no banco, ninguém fica adiado.
      const snoozeBy = new Map<string, string>();
      try {
        const { data: snoozeRows, error: snoozeErr } = await sb
          .from("coach_students")
          .select("student_id, feedback_snoozed_until")
          .eq("coach_id", coachId)
          .eq("status", "active")
          .not("feedback_snoozed_until", "is", null);
        if (!snoozeErr) {
          const today = localDateKey();
          (snoozeRows ?? []).forEach((r: { student_id: string; feedback_snoozed_until: string | null }) => {
            if (r.feedback_snoozed_until && r.feedback_snoozed_until >= today) snoozeBy.set(r.student_id, r.feedback_snoozed_until);
          });
        }
      } catch { /* sem adiamento */ }

      const [{ data: sProfiles }, { data: profiles }, { data: lastCi }, { data: protoRows }, { data: accessSubs }, publishedByStudent] = await Promise.all([
        supabase.from("student_profiles").select("user_id, full_name").in("user_id", ids),
        supabase.from("profiles").select("user_id, full_name, email").in("user_id", ids),
        supabase
          .from("check_ins")
          .select("student_id, coach_id, submitted_at, updated_at, payload, coach_feedback")
          .in("student_id", ids)
          // Registros anteriores ao trigger podem não ter coach_id. Como os
          // alunos acima já pertencem ao vínculo ativo, esses legados entram
          // como fallback sem misturar check-ins de outro coach identificado.
          .or(`coach_id.eq.${coachId},coach_id.is.null`)
          .order("submitted_at", { ascending: false })
          .limit(ids.length * 3), // teto explícito, evita full-scan se aluno tiver muitos check-ins
        supabase
          .from("protocols")
          .select("student_id, created_at, student_first_viewed_at")
          .in("student_id", ids)
          .eq("coach_id", coachId)
          .eq("is_template", false)
          .order("created_at", { ascending: true }), // o primeiro da lista por aluno = 1º protocolo salvo
        // Plano só de acesso (sem a coluna ainda, a consulta falha e ninguém é silenciado).
        sb
          .from("student_subscriptions")
          .select("student_id")
          .eq("coach_id", coachId)
          .in("student_id", ids)
          .in("status", ["active", "pending", "overdue"])
          .eq("plan_kind", "access"),
        // Quando o coach publicou o protocolo: publicar depois do check-in conta como resposta.
        fetchLastPublishByStudent(ids, coachId),
      ]);
      const accessOnlyIds = new Set(((accessSubs ?? []) as { student_id: string }[]).map((r) => r.student_id));


      // O "último check-in" mede o atraso DO ALUNO, então usa somente
      // submitted_at. Usar updated_at aqui fazia um check-in antigo virar o
      // "mais recente" quando o coach editava o feedback dele depois — e o
      // aluno aparecia atrasado mesmo tendo enviado um check-in novo.
      const effectiveTime = (c: { submitted_at: string }) =>
        new Date(c.submitted_at).getTime();

      const lastCiByStudent = new Map<string, string>();
      const lastCiTimeByStudent = new Map<string, number>();
      const lastCiPayloadByStudent = new Map<string, Record<string, unknown> | null>();
      lastCi?.forEach((c) => {
        const t = effectiveTime(c);
        const prevT = lastCiTimeByStudent.get(c.student_id);
        if (prevT === undefined || t > prevT) {
          lastCiTimeByStudent.set(c.student_id, t);
          lastCiByStudent.set(c.student_id, c.submitted_at);
          lastCiPayloadByStudent.set(
            c.student_id,
            ((c as { payload?: unknown }).payload as Record<string, unknown>) ?? null
          );
        }
      });

      // Pendências do coach: último check-in do aluno ainda sem resposta.
      const awaitingByStudent = awaitingReplyByStudent(
        (lastCi ?? []) as { student_id: string; submitted_at: string; coach_feedback: string | null }[],
        publishedByStudent,
      );

      // Data em que o ALUNO abriu um protocolo pela primeira vez. É esse
      // momento — e não o "coach salvou" — que liga o radar de feedback.
      const firstViewByStudent = new Map<string, string>();
      protoRows?.forEach((p) => {
        const viewed = (p as { student_first_viewed_at?: string | null }).student_first_viewed_at;
        if (!viewed) return;
        const prev = firstViewByStudent.get(p.student_id);
        if (!prev || new Date(viewed).getTime() < new Date(prev).getTime()) {
          firstViewByStudent.set(p.student_id, viewed);
        }
      });


      const rows: StudentStatus[] = ids.map((sid) => {
        const sp = sProfiles?.find((p) => p.user_id === sid);
        const pp = profiles?.find((p) => p.user_id === sid);
        const link = links.find((l) => l.student_id === sid)!;
        const warning = link.warning_days ?? 14;
        const critical = link.critical_days ?? 16;
        const interval = link.feedback_interval_days ?? feedbackIntervalDays ?? 14;
        const lastFeedback = lastCiByStudent.get(sid) ?? null;
        const firstOpenedAt = firstViewByStudent.get(sid) ?? null;

        // O radar só liga quando o aluno ABRIU o protocolo pela primeira vez
        // (ou quando ele já enviou algum check-in, caso de alunos antigos).
        // Antes disso nunca é crítico/atenção.
        const awaitingFirstProtocol = !firstOpenedAt && !lastFeedback;
        // Referência pra contar dias: último check-in ou, na falta dele, a
        // primeira abertura do protocolo pelo aluno.
        const referenceDate = lastFeedback ?? firstOpenedAt;
        const accessOnly = accessOnlyIds.has(sid);
        const pause = pauseBy.get(sid) ?? null;
        // Pausado: fica no painel, mas fora do radar (sem alerta, sinal ou fila de resposta).
        const muted = accessOnly || !!pause;
        const snoozedUntil = snoozeBy.get(sid) ?? null;

        const name =
          sp?.full_name ||
          pp?.full_name ||
          (pp?.email ? pp.email.split("@")[0] : "") ||
          `Aluno ${sid.slice(0, 6)}`;
        return {
          id: sid,
          name,
          email: pp?.email || "",
          lastAnamnesis: null,
          lastFeedback,
          lastWorkout: null,
          lastMeal: null,
          alertLevel: awaitingFirstProtocol || muted || snoozedUntil ? "ok" : getAlertLevel(referenceDate, warning, critical),
          awaitingFirstProtocol,
          daysInactive: awaitingFirstProtocol ? 0 : daysSince(referenceDate),
          daysSinceLastFeedback: awaitingFirstProtocol ? 0 : daysSince(referenceDate),
          goal: "—",
          currentWeight: null,
          targetWeight: null,
          feedbackIntervalDays: interval,
          warningDays: warning,
          criticalDays: critical,
          weightTrend: { deltaKg: null, direction: null, isStagnant: false },
          clinicalSignal: muted ? null : getClinicalSignal(lastCiPayloadByStudent.get(sid) ?? null),
          insightSituacao: null,
          awaitingReply: muted ? null : awaitingByStudent.get(sid) ?? null,
          accessOnly,
          manualOrder: manualOrderBy.get(sid) ?? null,
          pausedAt: pause?.at ?? null,
          pausedReason: pause?.reason ?? null,
          snoozedUntil,
        };
      });

      rows.sort((a, b) => {
        const order: Record<AlertLevel, number> = { critical: 0, warning: 1, ok: 2 };
        // Pausados por último na ordem de prioridade.
        return Number(!!a.pausedAt) - Number(!!b.pausedAt) || order[a.alertLevel] - order[b.alertLevel];
      });

      return { rows };
    },
  });

  const allRows = summaryQuery.data?.rows ?? [];

  // Stats globais: sempre sobre o conjunto completo de alunos ativos do
  // coach, não sobre a página filtrada — o card de resumo (críticos/
  // atenção/ok) deve refletir o roster inteiro, independente do que o
  // coach está buscando/filtrando no momento.
  const stats = {
    total: allRows.length,
    critical: allRows.filter((s) => s.alertLevel === "critical").length,
    warning: allRows.filter((s) => s.alertLevel === "warning").length,
    ok: allRows.filter((s) => s.alertLevel === "ok" && !s.pausedAt).length,
    awaitingReply: allRows.filter((s) => !!s.awaitingReply).length,
    paused: allRows.filter((s) => !!s.pausedAt).length,
  };

  // [FIX] search + filter aplicados sobre o conjunto completo, ANTES da
  // paginação — corrige o bug de lista vazia ao buscar/filtrar.
  const filtered = allRows.filter((s) => {
    const matchSearch = (s.name || "").toLowerCase().includes(search.toLowerCase());
    const matchFilter =
      filter === "all" ? true
      : filter === "awaiting_reply" ? !!s.awaitingReply
      : filter === "bad_signal" ? s.clinicalSignal === "alerta" || s.clinicalSignal === "atencao"
      : filter === "paused" ? !!s.pausedAt
      // "Em dia" não mistura pausados (eles têm filtro próprio).
      : s.alertLevel === filter && !(filter === "ok" && s.pausedAt);
    return matchSearch && matchFilter;
  });
  // Na caixa "aguardando minha resposta", quem espera há mais tempo vem primeiro.
  if (filter === "awaiting_reply") {
    filtered.sort(
      (a, b) => new Date(a.awaitingReply!.since).getTime() - new Date(b.awaitingReply!.since).getTime(),
    );
  } else if (sort === "manual") {
    filtered.sort(compareManualOrder);
  }

  const filteredCount = filtered.length;
  const totalCount = allRows.length;

  // Paginação em memória sobre o resultado já filtrado. Com o teto de
  // ~50-60 alunos/coach isso é trivial; se o teto crescer muito no futuro,
  // mover search/filter para .ilike()/.in() no Supabase antes do .range().
  const pageStart = page * pageSize;
  const pageRows = filtered.slice(pageStart, pageStart + pageSize);
  const pageIds = pageRows.map((s) => s.id);

  // PHASE B — enriquecimento pesado, só dos alunos filtrados na página atual.
  const detailQuery = useQuery({
    queryKey: queryKeys.coachStudentsDetail(coachId, page, pageIds),
    enabled: !!coachId && pageIds.length > 0,
    queryFn: async () => {
      const [{ data: ana }, { data: ci }, { data: plans }, { data: insights }] = await Promise.all([
        supabase
          .from("anamnesis")
          .select("student_id, submitted_at, updated_at, baseline_metrics")
          .in("student_id", pageIds)
          .order("updated_at", { ascending: false }),
        supabase
          .from("check_ins")
          .select("student_id, submitted_at, updated_at, current_metrics")
          .in("student_id", pageIds)
          .order("submitted_at", { ascending: false })
          .limit(pageIds.length * 3), // teto de segurança — limit(pageIds.length) sozinho NÃO garante
          // 1 check-in por aluno: como a ordenação mistura check-ins de todos os
          // alunos da página, um aluno com vários check-ins recentes pode "tomar"
          // as vagas de outro aluno com check-ins mais espaçados, fazendo esse
          // outro aluno cair no fallback do peso da Anamnese (baseline) em vez do
          // peso do check-in mais recente dele.
        supabase
          .from("coach_plans")
          .select("student_id, goal")
          .in("student_id", pageIds)
          .eq("coach_id", coachId!),
        supabase
          .from("coach_insights")
          .select("student_id, situacao")
          .in("student_id", pageIds),
      ]);

      const anaBy = new Map<string, { submitted_at: string | null; updated_at: string | null; baseline_metrics: Record<string, unknown> | null }>();
      ana?.forEach((a) => {
        if (!anaBy.has(a.student_id)) {
          anaBy.set(a.student_id, {
            submitted_at: a.submitted_at,
            updated_at: a.updated_at,
            baseline_metrics: (a.baseline_metrics as Record<string, unknown>) || null,
          });
        }
      });
      // Retemos os DOIS check-ins mais recentes por aluno (por submitted_at —
      // edição de feedback pelo coach não reordena o histórico). O mais
      // recente alimenta o peso atual; o anterior, a tendência (weightTrend).
      type CiRow = { submitted_at: string; current_metrics: Record<string, unknown> | null; t: number };
      const ciByAll = new Map<string, CiRow[]>();
      ci?.forEach((c) => {
        const t = new Date(c.submitted_at).getTime();
        const row: CiRow = {
          submitted_at: c.submitted_at,
          current_metrics: (c.current_metrics as Record<string, unknown>) || null,
          t,
        };
        const arr = ciByAll.get(c.student_id) ?? [];
        arr.push(row);
        ciByAll.set(c.student_id, arr);
      });
      const ciBy = new Map<string, { submitted_at: string; current_metrics: Record<string, unknown> | null }>();
      const ciPrevBy = new Map<string, { submitted_at: string; current_metrics: Record<string, unknown> | null }>();
      ciByAll.forEach((arr, sid) => {
        arr.sort((a, b) => b.t - a.t);
        if (arr[0]) ciBy.set(sid, { submitted_at: arr[0].submitted_at, current_metrics: arr[0].current_metrics });
        if (arr[1]) ciPrevBy.set(sid, { submitted_at: arr[1].submitted_at, current_metrics: arr[1].current_metrics });
      });
      const planBy = new Map<string, string>();
      plans?.forEach((p) => {
        if (!planBy.has(p.student_id)) planBy.set(p.student_id, p.goal || "—");
      });

      const insightBy = new Map<string, CoachInsightSituacao>();
      insights?.forEach((i) => {
        if (i.situacao && !insightBy.has(i.student_id)) {
          insightBy.set(i.student_id, i.situacao as CoachInsightSituacao);
        }
      });

      return { anaBy, ciBy, ciPrevBy, planBy, insightBy };
    },
  });

  const parseWeight = (raw: unknown): number | null => {
    if (typeof raw === "number" && isFinite(raw)) return raw;
    if (typeof raw === "string") {
      const n = parseFloat(raw.replace(",", "."));
      return isFinite(n) ? n : null;
    }
    return null;
  };

  const enrichedPage: StudentStatus[] = pageRows.map((s) => {
    const d = detailQuery.data;
    if (!d) return s;
    const a = d.anaBy.get(s.id);
    const c = d.ciBy.get(s.id);
    const cPrev = d.ciPrevBy.get(s.id);
    const goal = d.planBy.get(s.id) || "—";
    const ciM = (c?.current_metrics as Record<string, unknown>) || {};
    const baseM = (a?.baseline_metrics as Record<string, unknown>) || {};
    const v = ciM.peso ?? ciM.weight ?? baseM.peso;
    const currentWeight = parseWeight(v);

    // weightTrend: compara peso do check-in mais recente com o do anterior.
    // Fallback: se só houver 1 check-in, usa peso da anamnese (baseline).
    const latestWeight = parseWeight(ciM.peso ?? ciM.weight);
    const prevWeight =
      parseWeight((cPrev?.current_metrics as Record<string, unknown> | null)?.peso
                  ?? (cPrev?.current_metrics as Record<string, unknown> | null)?.weight)
      ?? parseWeight(baseM.peso ?? baseM.weight);

    let weightTrend: WeightTrend = { deltaKg: null, direction: null, isStagnant: false };
    if (latestWeight != null && prevWeight != null) {
      const deltaKg = Math.round((latestWeight - prevWeight) * 10) / 10;
      const direction: "up" | "down" | "flat" =
        Math.abs(deltaKg) < 0.05 ? "flat" : deltaKg > 0 ? "up" : "down";
      const isCanonicalGoal = (CANONICAL_GOALS as string[]).includes(goal);
      const isStagnant =
        Math.abs(deltaKg) < STAGNATION_MARGIN_KG &&
        isCanonicalGoal &&
        (goal as Goal) !== "manter";
      weightTrend = { deltaKg, direction, isStagnant };
    }

    return {
      ...s,
      lastAnamnesis: a?.submitted_at || a?.updated_at || null,
      goal,
      currentWeight,
      weightTrend,
      insightSituacao: d.insightBy.get(s.id) ?? null,
    };
  });

  // Fila completa (todas as páginas) de quem espera resposta, mais antigo primeiro.
  // Alimenta o "Enviar e abrir o próximo" do painel de feedback.
  const awaitingQueue = allRows
    .filter((s) => !!s.awaitingReply)
    .sort((a, b) => new Date(a.awaitingReply!.since).getTime() - new Date(b.awaitingReply!.since).getTime());

  return {
    students: enrichedPage,
    awaitingQueue,
    // Lista inteira já buscada/filtrada, na ordem da tela (todas as páginas).
    // Vira a fila do "Próximo aluno" na edição de protocolo.
    filteredAll: filtered,
    // Todos os alunos ativos na "Minha ordem" (para o Organizar).
    manualOrderedAll: [...allRows].sort(compareManualOrder),
    totalCount,
    filteredCount,
    stats,
    isLoading: summaryQuery.isLoading,
    isFetchingDetail: detailQuery.isFetching,
  };
}
