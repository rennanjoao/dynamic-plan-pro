import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate, useSearchParams } from "react-router-dom";
import { withOfflineFallback } from "@/lib/offlineCache";
import { LoadFailed, OfflineBanner } from "@/components/student/OfflineNotice";
import { ArrowLeft, Pill, Info, UtensilsCrossed, Calendar, Copy, ChevronDown, Sun, Dumbbell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ProtocolPayloadSchema, WEEKDAYS } from "@/lib/protocolSchema";
import ProtocolQuestionButton from "@/components/student/ProtocolQuestionButton";
import { useHighlightTarget } from "@/hooks/useHighlightTarget";
import { slug } from "@/lib/slug";
import { ABBR, todayKey } from "@/lib/weekCycle";
import { supplementsForToday, normalizeTiming, timingRank } from "@/lib/supplementsToday";
import {
  COPY_BUTTONS, SUPPLEMENT_KIND_ORDER, buildCopyText, groupByKind, parseFormulaActives,
  resolveSupplementKind, supplementUsageLine,
} from "@/lib/supplementPurchase";
import { useAuthUserId } from "@/hooks/useAuthUserId";
import { PageLoader } from "@/components/ui/PageLoader";
import PreviewModeBar from "@/components/student/PreviewModeBar";
import { useStudentViewCoachIdentity } from "@/hooks/useCoachIdentity";
import { coachOf } from "@/lib/coachWords";
import { previewPayload } from "@/lib/coachPreview";

// ─── Card interno recolhível ─────────────────────────────────────────────────
// Cada diretriz vive dentro de um card que inicia minimizado; o aluno clica
// no cabeçalho (ou no chevron) para expandir/recolher. `headerExtra` permite
// um controle adicional no cabeçalho (ex.: botão "Copiar para cotação") sem
// que ele dispare o toggle de abrir/fechar.
function GuidelineAccordionItem({
  isOpen,
  onToggle,
  icon,
  title,
  headerExtra,
  children,
}: {
  isOpen: boolean;
  onToggle: () => void;
  icon: ReactNode;
  title: string;
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="glass rounded-2xl border border-white/[0.06] overflow-hidden">
      <div className="flex items-center gap-2 p-4">
        <button
          type="button"
          onClick={onToggle}
          className="flex-1 min-w-0 flex items-center gap-2 text-left"
        >
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2 min-w-0">
            {icon} <span className="truncate">{title}</span>
          </h2>
        </button>
        {headerExtra}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-label={isOpen ? "Recolher" : "Expandir"}
          className="shrink-0 p-1 -m-1"
        >
          <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
        </button>
      </div>
      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-white/[0.06]">
          {children}
        </div>
      )}
    </div>
  );
}

export default function Supplements() {
  const navigate = useNavigate();
  const coach = useStudentViewCoachIdentity();
  const userId = useAuthUserId();
  const [searchParams] = useSearchParams();
  const previewAs = searchParams.get("previewAs");
  const draftPreview = searchParams.get("draftPreview") === "1";
  useHighlightTarget();

  // Todos os cards internos iniciam minimizados/recolhidos.
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const offlineCopy = !searchParams.get("previewAs") && !draftPreview;
  const { data: plan, isLoading, isError, refetch } = useQuery({
    queryKey: ["student-supps-json", userId, draftPreview],
    enabled: !!userId,
    networkMode: "always",
    refetchOnReconnect: true,
    queryFn: () => withOfflineFallback("diretrizes", userId, offlineCopy, async () => {
      // 1) Try active protocol first (most recent data structure)
      const { data: protocol, error: protocolError } = await supabase
        .from("protocols")
        .select("id, payload, updated_at")
        .eq("student_id", userId)
        .eq("is_template", false)
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (protocolError) throw protocolError;

      const { data: draftRow } = draftPreview && protocol?.id
        ? await supabase.from("protocol_drafts").select("payload").eq("protocol_id", protocol.id).maybeSingle()
        : { data: null };
      const draft = draftRow?.payload as Record<string, unknown> | null | undefined;
      const pPayload =
        previewPayload(draftPreview, userId) ??
        (draftPreview && draft && Object.keys(draft).length > 0
          ? draft
          : (protocol?.payload as Record<string, unknown> | null)) ?? null;
      const hasProtocolData =
        pPayload &&
        ((pPayload.guidelines && Object.keys(pPayload.guidelines as object).length > 0) ||
          (Array.isArray(pPayload.supplements) && (pPayload.supplements as unknown[]).length > 0));

      if (hasProtocolData) return pPayload;

      // 2) Fallback: legacy coach_plans.diet_strategy_json
      const { data: legacy, error } = await supabase
        .from("coach_plans")
        .select("diet_strategy_json")
        .eq("student_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return legacy?.diet_strategy_json ?? null;
    }),
  });
  const planData = plan?.data;

  if (isLoading) return <PageLoader />;

  if (isError && !plan) return <LoadFailed onRetry={() => void refetch()} onBack={() => navigate(-1)} />;

  const rawPayload = planData || {};
  const parsed = ProtocolPayloadSchema.safeParse(rawPayload);
  const safePayload: any = parsed.success ? parsed.data : rawPayload;

  const g = safePayload?.guidelines ?? {};
  const trainingGuideline: string     = g.training         ?? "";
  const dietGuideline: string         = g.diet             ?? "";
  const weekOrganization: string      = g.weekOrganization ?? "";
  const supplementationGuideline: string = g.supplementation ?? "";
  const supplements: any[]            = Array.isArray(safePayload?.supplements) ? safePayload.supplements : [];
  const supplementCombos: any[]       = Array.isArray(safePayload?.supplementCombos) ? safePayload.supplementCombos : [];

  const hasAnything =
    trainingGuideline.trim() ||
    dietGuideline.trim() ||
    weekOrganization.trim() ||
    supplementationGuideline.trim() ||
    supplements.length > 0;

  return (
    <div className="min-h-screen bg-background">
      <PreviewModeBar />
      <header className={`bg-background border-b px-4 py-3 flex items-center gap-3 shadow-sm ${!previewAs ? "sticky top-0 z-40" : ""}`}>
        <Button aria-label="Voltar à área do aluno" variant="ghost" size="icon" onClick={() => navigate("/student-area")}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-bold text-foreground">Diretrizes & Suplementação</h1>
          <p className="text-xs text-muted-foreground">Orientações {coachOf(coach)}</p>
        </div>
        
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-5">
        {plan?.offlineSince && <OfflineBanner since={plan.offlineSince} onRetry={() => void refetch()} />}
        {/* Hoje — o que tomar no dia (só mostra; decisão do Rennan 18/11).
            Antes a aluna via todos os suplementos e precisava descobrir sozinha
            quais manipulados eram do dia. */}
        {(() => {
          const dk = todayKey();
          const todayGroups = supplementsForToday(supplements, supplementCombos, dk);
          if (todayGroups.length === 0) return null;
          const dayLabel = WEEKDAYS.find((d) => d.key === dk)?.label ?? "";
          return (
            <section className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3" data-testid="supplements-today">
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Sun className="w-4 h-4 text-primary" /> Hoje{dayLabel ? ` · ${dayLabel}` : ""}
              </h2>
              <ul className="space-y-2.5">
                {todayGroups.map((g, gi) => (
                  <li key={gi} className="flex gap-3">
                    <span className="w-24 shrink-0 text-[12px] font-bold uppercase tracking-wide text-primary pt-0.5">{g.timing}</span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {g.comboName && <p className="text-[12px] font-semibold text-muted-foreground">{g.comboName}</p>}
                      {g.items.map((it, ii) => (
                        <p key={ii} className="text-sm text-foreground leading-snug break-words whitespace-pre-wrap">
                          <span className="font-semibold">{it.alias || it.name}</span>
                          {(it.usage || it.dose) && <> — {it.usage || it.dose}</>}
                          {it.mealRef && <span className="text-muted-foreground"> · com {it.mealRef}</span>}
                        </p>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })()}

        {/* 0. Diretrizes de Treino */}
        {trainingGuideline.trim() && (
          <GuidelineAccordionItem
            isOpen={!!openSections.treino}
            onToggle={() => toggleSection("treino")}
            icon={<Dumbbell className="w-4 h-4 text-primary" />}
            title="Diretrizes de Treino"
          >
            <p className="text-sm whitespace-pre-wrap text-foreground/85 leading-relaxed">{trainingGuideline}</p>
          </GuidelineAccordionItem>
        )}

        {/* 1. Sono */}
        {supplementationGuideline.trim() && (
          <GuidelineAccordionItem
            isOpen={!!openSections.sono}
            onToggle={() => toggleSection("sono")}
            icon={<Info className="w-4 h-4 text-primary" />}
            title="Sono"
          >
            <p className="text-sm whitespace-pre-wrap text-foreground/85 leading-relaxed">{supplementationGuideline}</p>
          </GuidelineAccordionItem>
        )}

        {/* 2. Organização da Semana */}
        {weekOrganization.trim() && (
          <GuidelineAccordionItem
            isOpen={!!openSections.semana}
            onToggle={() => toggleSection("semana")}
            icon={<Calendar className="w-4 h-4 text-primary" />}
            title="Organização da Semana"
          >
            <p className="text-sm whitespace-pre-wrap text-foreground/85 leading-relaxed">{weekOrganization}</p>
          </GuidelineAccordionItem>
        )}

        {/* 3. Diretrizes da Dieta */}
        {dietGuideline.trim() && (
          <GuidelineAccordionItem
            isOpen={!!openSections.dieta}
            onToggle={() => toggleSection("dieta")}
            icon={<UtensilsCrossed className="w-4 h-4 text-primary" />}
            title="Diretrizes da Dieta"
          >
            <p className="text-sm whitespace-pre-wrap text-foreground/85 leading-relaxed">{dietGuideline}</p>
          </GuidelineAccordionItem>
        )}

        {/* 4. Suplementos agrupados por horário */}
        {supplements.length > 0 && (() => {
          // Índices consumidos por combos → não aparecem soltos.
          const boundSet = new Set<number>();
          supplementCombos.forEach((c: any) =>
            (Array.isArray(c?.supplementIndexes) ? c.supplementIndexes : []).forEach((i: number) => boundSet.add(i))
          );
          const unbound = supplements.filter((_: any, i: number) => !boundSet.has(i));
          const formatFrequency = (days: unknown): string => {
            const list = Array.isArray(days) ? days : [];
            if (list.length === 0) return "Hormônio/Manipulado";
            if (list.length === 7) return "Hormônio/Manipulado — todos os dias";
            const labels = list.map((d) => ABBR[String(d)] ?? String(d));
            return `Hormônio/Manipulado — ${labels.join(", ")}`;
          };
          const groups = unbound.reduce((acc: Record<string, any[]>, s: any) => {
            const key = s.category === "hormonio_manipulado"
              ? formatFrequency(s.weeklyFrequency)
              : normalizeTiming(s.timing);
            (acc[key] = acc[key] || []).push(s);
            return acc;
          }, {});
          const rank = (k: string) => (k.startsWith("Hormônio/Manipulado") ? 600 : timingRank(k));
          const keys = Object.keys(groups).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

          // Item do checklist: apelido (com "Ver fórmula") ou fórmula completa quebrando linha no mobile;
          // manipulado mostra "Forma • posologia", pronto/farmácia mostram a dose. Nunca "Outro".
          const renderItem = (s: any, i: number) => {
            const alias = typeof s.studentAlias === "string" ? s.studentAlias.trim() : "";
            const usage = supplementUsageLine(s);
            const isManip = resolveSupplementKind(s) === "manipulacao";
            const actives = isManip ? parseFormulaActives(s.name, s.pharmaceuticalForm) : [];
            const days: string[] = Array.isArray(s.weeklyFrequency) && s.category !== "hormonio_manipulado" ? s.weeklyFrequency : [];
            return (
              <li
                key={i}
                id={`supplement-${slug(s.name)}`}
                className="border-b border-border/40 last:border-0 pb-2 last:pb-0"
              >
                <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                  <span className="text-primary">•</span>{" "}
                  <span className="font-bold">{alias || s.name}</span>
                  {usage && <span className="font-bold"> — {usage}</span>}
                </p>
                {alias && (
                  <details className="pl-3 mt-0.5 group">
                    <summary className="text-[11px] text-primary cursor-pointer select-none">Ver fórmula</summary>
                    <div className="text-xs text-foreground/85 mt-1 break-words whitespace-pre-wrap">
                      {actives.length > 1
                        ? actives.map((a, ai) => <p key={ai}>• {a}</p>)
                        : actives[0] ?? s.name}
                    </div>
                  </details>
                )}
                {typeof s.mealRef === "string" && s.mealRef.trim() && (
                  <p className="text-[11px] text-muted-foreground pl-3 mt-0.5">Com {s.mealRef.trim()}</p>
                )}
                {days.length > 0 && (
                  <p className="text-[11px] text-muted-foreground pl-3 mt-0.5">
                    {days.map((d) => ABBR[String(d)] ?? String(d)).join(", ")}
                  </p>
                )}
                {s.notes && (
                  <p className="text-xs text-muted-foreground italic mt-0.5 pl-3 whitespace-pre-wrap break-words">{s.notes}</p>
                )}
              </li>
            );
          };

          // Botões de cópia por tipo (Manipulação · Prontos · Farmácia) — só os grupos com itens.
          // Consideram TODOS os suplementos (soltos e em combos) marcados "Incluir na cotação/compra"
          // (needsPurchase !== false; itens antigos sem o campo entram). A lista principal não muda:
          // os desmarcados continuam visíveis, só não entram em nenhum botão.
          const purchaseGroups = groupByKind(supplements);
          const kindsWithItems = SUPPLEMENT_KIND_ORDER.filter((k) => purchaseGroups[k].length > 0);

          const copyKind = async (kind: (typeof SUPPLEMENT_KIND_ORDER)[number]) => {
            try {
              await navigator.clipboard.writeText(buildCopyText(kind, purchaseGroups[kind]));
              toast.success(COPY_BUTTONS[kind].toast);
            } catch {
              toast.error("Não foi possível copiar");
            }
          };

          return (
            <GuidelineAccordionItem
              isOpen={!!openSections.suplementacao}
              onToggle={() => toggleSection("suplementacao")}
              icon={<Pill className="w-4 h-4 text-primary" />}
              title="Suplementos prescritos"
            >
              <div className="space-y-3">
                {kindsWithItems.length > 0 && (
                  <div className="flex flex-wrap gap-2 pb-1">
                    {kindsWithItems.map((k) => (
                      <Button
                        key={k}
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => copyKind(k)}
                      >
                        <Copy className="w-3.5 h-3.5 mr-1" /> {COPY_BUTTONS[k].button}
                      </Button>
                    ))}
                  </div>
                )}

                {/* Combos primeiro (nome do combo como cabeçalho) */}
                {supplementCombos.map((c: any, ci: number) => {
                  const indexes: number[] = Array.isArray(c?.supplementIndexes) ? c.supplementIndexes : [];
                  const items = indexes
                    .map((i) => supplements[i])
                    .filter(Boolean);
                  if (items.length === 0) return null;
                  return (
                    <div key={`combo-${ci}`} className="glass rounded-2xl p-4 border border-primary/20 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 flex-wrap min-w-0">
                          <Badge
                            variant="outline"
                            className="text-xs border-primary/60 text-primary bg-primary/10 font-bold max-w-full whitespace-normal break-words text-left h-auto"
                          >
                            {c.name || "Combo"}
                          </Badge>
                          {normalizeTiming(c.timing) !== "Sem horário" && (
                            <span className="text-[11px] text-muted-foreground mt-1">{normalizeTiming(c.timing)}</span>
                          )}
                        </div>
                        <span className="text-[11px] text-muted-foreground shrink-0">{items.length} item(ns)</span>
                      </div>

                      <ul className="space-y-2 pt-1">
                        {items.map((s: any, i: number) => renderItem(s, i))}
                      </ul>
                    </div>
                  );
                })}

                {/* Depois, os suplementos soltos agrupados por horário */}
                {keys.map((timing) => (
                  <div key={timing} className="glass rounded-2xl p-4 border border-white/[0.06] space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="text-xs border-primary/40 text-primary bg-primary/5">
                        {timing}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">{groups[timing].length} item(ns)</span>
                    </div>
                    <ul className="space-y-2 pt-1">
                      {groups[timing].map((s: any, i: number) => renderItem(s, i))}
                    </ul>
                  </div>
                ))}
              </div>
            </GuidelineAccordionItem>
          );
        })()}

        {!hasAnything && (
          <p className="text-center text-muted-foreground italic py-10">
            Diretrizes ainda não publicadas.
          </p>
        )}

        <div className="pt-2">
          <ProtocolQuestionButton context="supplement" variant="full" />
        </div>
      </main>
    </div>
  );
}
