/**
 * DynamicRoutine.tsx — Visão Principal da Dieta e Treino (Rotina)
 *
 * Agora este arquivo lê o JSON real do aluno (coach_plans) e renderiza o poderoso
 * StructuredMealsViewer.tsx que replica a inteligência do protocolo HTML original.
 */

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import StudentToolbar from "@/components/student/StudentToolbar";
import ProtocolQuestionButton from "@/components/student/ProtocolQuestionButton";
import StructuredMealsViewer from "@/components/student/StructuredMealsViewer";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";
import { useWakeLock } from "@/hooks/useWakeLock";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { useAuthUserId } from "@/hooks/useAuthUserId";
import { PageLoader } from "@/components/ui/PageLoader";
import PreviewModeBar from "@/components/student/PreviewModeBar";
import PreviousProtocolButton from "@/components/student/PreviousProtocolButton";
import { previewPayload } from "@/lib/coachPreview";
import { withOfflineFallback } from "@/lib/offlineCache";
import { LoadFailed, OfflineBanner } from "@/components/student/OfflineNotice";


export default function DynamicRoutine() {
  const navigate = useNavigate();
  const userId = useAuthUserId({ redirectTo: "/auth" });
  const [searchParams] = useSearchParams();
  const previewAs = searchParams.get("previewAs");
  const draftPreview = searchParams.get("draftPreview") === "1";
  const queryClient = useQueryClient();
  useWakeLock();
  useHighlightTarget();


  const offlineCopy = !previewAs && !draftPreview;
  const { data: plan, isLoading, isError, refetch } = useQuery({
    queryKey: ["student-routine-json", userId, draftPreview],
    enabled: !!userId,
    // Sem sinal a consulta precisa rodar mesmo assim, para cair na cópia do aparelho.
    networkMode: "always",
    refetchOnReconnect: true,
    queryFn: () => withOfflineFallback("rotina", userId, offlineCopy, async () => {
      // 1) Fonte primária: protocols (gravação que o coach sempre garante que
      //    aconteceu — a réplica em coach_plans é "best effort" e pode falhar).
      const { data: protocol, error: protocolError } = await supabase
        .from("protocols")
        .select("id, payload")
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
          diet_strategy_json: effective,
          workout_periodization_json: effective,
        };
      }

      // 2) Fallback: coach_plans (cópia legada) — SÓ para quem nunca teve
      //    protocolo. Se existe protocolo (ex.: o coach desativou para revisar),
      //    mostrar a cópia legada exibiria uma dieta antiga como se fosse a atual.
      const { count: anyProtocol, error: countError } = await supabase
        .from("protocols")
        .select("id", { count: "exact", head: true })
        .eq("student_id", userId)
        .eq("is_template", false);
      if (countError) throw countError;
      if ((anyProtocol ?? 0) > 0) return null;

      const { data, error } = await supabase
        .from("coach_plans")
        .select("diet_strategy_json, workout_periodization_json")
        .eq("student_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;

      return data ?? null;
    }),
    staleTime: 60_000,
  });
  const planData = plan?.data;

  // [FIX] Sem isto, se o coach publicar um protocolo novo enquanto o aluno já
  // está com esta tela aberta, ela não atualiza sozinha.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`routine-live-${userId}`)
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: "protocols", filter: `student_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["student-routine-json", userId] })
      )
      .on(
        "postgres_changes" as never,
        { event: "*", schema: "public", table: "coach_plans", filter: `student_id=eq.${userId}` },
        () => queryClient.invalidateQueries({ queryKey: ["student-routine-json", userId] })
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);

  const { data: profile } = useQuery({
    queryKey: ["student-profile", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("user_id", userId)
        .maybeSingle();
      return data ?? null;
    },
    staleTime: 300_000,
  });

  // Altura do cabeçalho fixo: a barra de carbo/cru-cozido gruda logo abaixo dele.
  const headerRef = useRef<HTMLElement>(null);
  const [headerH, setHeaderH] = useState(0);
  useEffect(() => {
    const el = headerRef.current;
    if (!el || previewAs) return;
    const update = () => setHeaderH(Math.round(el.getBoundingClientRect().height));
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [previewAs, isLoading, planData]);

  if (isLoading) return <PageLoader />;

  if (isError && !plan) return <LoadFailed onRetry={() => void refetch()} onBack={() => navigate(-1)} />;

  // Se o coach não publicou nenhum plano
  if (!planData || (!planData.diet_strategy_json && !planData.workout_periodization_json)) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <PreviewModeBar />
        <header className={`bg-background/80 backdrop-blur border-b px-4 py-3 flex items-center gap-3 ${!previewAs ? "sticky top-0 z-10" : ""}`}>
          <Button aria-label="Voltar" variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-lg font-bold text-foreground">Rotina</h1>
            <p className="text-xs text-muted-foreground">Aguardando o seu treinador</p>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-4">
          <Card className="w-full max-w-md border-dashed">
            <CardContent className="p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
                <Sparkles className="w-7 h-7 text-primary" />
              </div>
              <h2 className="text-base font-bold text-foreground">Dieta em Construção</h2>
              <p className="text-sm text-muted-foreground">
                Seu treinador está montando sua estratégia. Assim que o protocolo for publicado, a sua dieta aparecerá aqui.
              </p>
              <Button onClick={() => navigate(-1)} variant="outline" className="mt-4">
                Voltar
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  // Tenta parsear o JSON para garantir a compatibilidade
  const rawPayload = planData.diet_strategy_json || planData.workout_periodization_json || {};
  const parsed = ProtocolPayloadSchema.safeParse(rawPayload);
  const safePayload = parsed.success ? parsed.data : rawPayload;

  return (
    <div className="min-h-screen bg-background" style={{ ["--diet-sticky-top" as string]: `${headerH}px` }}>
      {/* Header Fixo */}
      <PreviewModeBar />
      <header ref={headerRef} className={`bg-background/80 backdrop-blur border-b px-4 py-3 flex items-center gap-3 ${!previewAs ? "sticky top-0 z-10" : ""}`}>
        <Button aria-label="Voltar" variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-foreground">Plano Alimentar</h1>
          <p className="text-xs text-muted-foreground">Estratégia Nutricional</p>
        </div>
        <PreviousProtocolButton studentId={userId} kind="dieta" />
      </header>


      {/* Conteúdo Principal (100% de largura no mobile, restrito no PC) */}
      <main className="max-w-3xl mx-auto px-4 py-5 space-y-6">
        {plan?.offlineSince && <OfflineBanner since={plan.offlineSince} onRetry={() => void refetch()} />}
        
        {/* Ferramentas de Estudante (Guias) */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-2 scrollbar-hide">
          <StudentToolbar />
        </div>

        {/* O COMPONENTE MÁGICO (Abas e Refeições) */}
        <StructuredMealsViewer payload={safePayload} studentName={profile?.full_name ?? undefined} canReportDifficulty={!previewAs && !draftPreview} />

        <ProtocolQuestionButton context="meal" variant="full" />

        <div className="h-10" />
      </main>
    </div>
  );
}
