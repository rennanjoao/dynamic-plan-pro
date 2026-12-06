import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { sb } from "@/integrations/supabase/untyped";
import { queryKeys } from "@/lib/queryKeys";
import { previewPayload } from "@/lib/coachPreview";

export interface Anamnesis {
  id: string;
  student_id: string;
  baseline_metrics: Record<string, number>;
  payload: Record<string, unknown>;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CheckIn {
  id: string;
  student_id: string;
  current_metrics: Record<string, number>;
  payload: Record<string, unknown>;
  coach_feedback: string | null;
  photo_url: string | null;
  submitted_at: string;
}

export interface Protocol {
  id: string;
  student_id: string;
  title: string;
  html_content: string;
  payload?: Record<string, unknown> | null;
  persisted_draft?: Record<string, unknown> | null;
  active: boolean;
  updated_at: string;
}

export function useStudentData(explicitStudentId?: string) {
  const qc = useQueryClient();
  const [searchParams] = useSearchParams();
  const previewAs = searchParams.get("previewAs");
  const draftPreview = searchParams.get("draftPreview") === "1";

  const { data: sessionUserId, isLoading: sessionLoading } = useQuery({
    queryKey: queryKeys.sessionUserId(),
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      return data.session?.user?.id ?? null;
    },
    staleTime: 5 * 60_000,
  });

  const studentId = explicitStudentId ?? previewAs ?? sessionUserId ?? null;

  const anamnesisQ = useQuery({
    queryKey: queryKeys.studentAnamnesis(studentId),
    enabled: !!studentId,
    // Realtime (abaixo) já invalida esta query quando a linha muda no banco —
    // não precisamos forçar refetch a cada montagem/foco de janela.
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb
        .from("anamnesis")
        .select("id, student_id, coach_id, baseline_metrics, payload, submitted_at, created_at, updated_at, body_fat, arm_relaxed, arm_flexed, student_edit_count")
        .eq("student_id", studentId!)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as Anamnesis) ?? null;
    },
  });

  const checkInsQ = useQuery({
    queryKey: queryKeys.studentCheckIns(studentId),
    enabled: !!studentId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb
        .from("check_ins")
        .select("id, student_id, coach_id, current_metrics, payload, coach_feedback, photo_url, submitted_at, created_at, updated_at, body_fat, arm_relaxed, arm_flexed, feedback_read_at, edit_count")
        .eq("student_id", studentId!)
        .order("submitted_at", { ascending: false });
      if (error) throw error;
      const rows = (data as unknown as Array<CheckIn & { updated_at?: string | null }>) ?? [];
      // Reordena pelo maior entre submitted_at e updated_at. Necessário porque
      // check-ins editados (mode "update") podem ter updated_at mais recente
      // que submitted_at em registros salvos antes da correção desse fluxo —
      // sem isso, um check-in editado recentemente pode ser tratado como
      // desatualizado em relação a outros registros mais antigos.
      rows.sort((a, b) => {
        const ta = Math.max(new Date(a.submitted_at).getTime(), new Date(a.updated_at || a.submitted_at).getTime());
        const tb = Math.max(new Date(b.submitted_at).getTime(), new Date(b.updated_at || b.submitted_at).getTime());
        return tb - ta;
      });
      return rows as unknown as CheckIn[];
    },
  });

  const protocolQ = useQuery({
    queryKey: queryKeys.studentProtocol(studentId),
    enabled: !!studentId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb
        .from("protocols")
        .select("*")
        .eq("student_id", studentId!)
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      // Prévia do coach: o protocolo que está na tela dele (mesmo sem publicar/salvar).
      const live = previewPayload(draftPreview, studentId);
      if (live) {
        return data
          ? { ...(data as unknown as Protocol), persisted_draft: live }
          : ({ id: "preview", student_id: studentId!, title: "Prévia", html_content: "", payload: live, persisted_draft: live, active: true, updated_at: new Date().toISOString() } as Protocol);
      }
      if (!data) return null;
      if (!draftPreview) return data as unknown as Protocol;
      const { data: draft, error: draftError } = await sb
        .from("protocol_drafts")
        .select("payload")
        .eq("protocol_id", data.id)
        .maybeSingle();
      if (draftError) throw draftError;
      return { ...(data as unknown as Protocol), persisted_draft: draft?.payload as Record<string, unknown> | undefined };
    },
  });

  // Objetivo do aluno (coach_plans.goal) — usado só para colorir deltas
  // (peso) de acordo com a meta; nunca bloqueia loading/error do resto do
  // hook, porque é dado auxiliar, não essencial pra tela funcionar.
  const goalQ = useQuery({
    queryKey: queryKeys.studentGoal(studentId),
    enabled: !!studentId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb
        .from("coach_plans")
        .select("goal")
        .eq("student_id", studentId!)
        .maybeSingle();
      if (error) throw error;
      return (data as { goal?: string } | null)?.goal ?? null;
    },
  });

  // Marca a PRIMEIRA abertura do protocolo pelo próprio aluno. É esse momento
  // que liga o radar de atraso de feedback no painel do coach — antes disso o
  // aluno não pode aparecer como crítico. Nunca marca em modo espelho/preview
  // (coach visualizando) nem quando o id vem explícito de outra tela.
  const protocolId = protocolQ.data?.id ?? null;
  const alreadyViewed = !!(protocolQ.data as { student_first_viewed_at?: string | null } | null)
    ?.student_first_viewed_at;
  useEffect(() => {
    if (!protocolId || alreadyViewed) return;
    if (previewAs || explicitStudentId) return;
    if (!sessionUserId || sessionUserId !== studentId) return;
    sb.rpc("mark_protocol_viewed", { p_protocol_id: protocolId }).then(
      ({ error }: { error: unknown }) => {
        if (error) console.warn("[useStudentData] mark_protocol_viewed falhou", error);
      },
    );
  }, [protocolId, alreadyViewed, previewAs, explicitStudentId, sessionUserId, studentId]);

  useEffect(() => {
    if (!studentId) return;
    const ch = sb
      // Nome único por instância: vários componentes usam este hook na mesma tela e,
      // nas versões novas do supabase-js, reusar o canal já inscrito derruba a tela.
      .channel(`student-data-${studentId}-${Math.random().toString(36).slice(2, 8)}`)
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "anamnesis", filter: `student_id=eq.${studentId}` }, () => {
        qc.invalidateQueries({ queryKey: queryKeys.studentAnamnesis(studentId) });
      })
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "check_ins", filter: `student_id=eq.${studentId}` }, () => {
        qc.invalidateQueries({ queryKey: queryKeys.studentCheckIns(studentId) });
      })
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "protocols", filter: `student_id=eq.${studentId}` }, () => {
        qc.invalidateQueries({ queryKey: queryKeys.studentProtocol(studentId) });
      })
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "coach_plans", filter: `student_id=eq.${studentId}` }, () => {
        qc.invalidateQueries({ queryKey: queryKeys.studentGoal(studentId) });
      })
      .on("postgres_changes" as never, { event: "*", schema: "public", table: "protocol_change_events", filter: `student_id=eq.${studentId}` }, () => {
        qc.invalidateQueries({ queryKey: queryKeys.coachUpdates(studentId) });
      })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [studentId, qc]);

  const isExplicit = !!explicitStudentId;

  const protocol = protocolQ.data ?? null;
  const effectiveProtocolPayload =
    draftPreview && protocol?.persisted_draft && Object.keys(protocol.persisted_draft).length > 0
      ? protocol.persisted_draft
      : protocol?.payload ?? null;

  return {
    studentId,
    anamnesis: anamnesisQ.data ?? null,
    checkIns: checkInsQ.data ?? [],
    protocol,
    effectiveProtocolPayload,
    goal: goalQ.data ?? null,
    loading:
      (!isExplicit && sessionLoading) ||
      (!!studentId && (anamnesisQ.isLoading || checkInsQ.isLoading || protocolQ.isLoading)),
    error: anamnesisQ.error || checkInsQ.error || protocolQ.error,
  };
}
