/**
 * PriorityQueuePanel.tsx — Fila única de prioridade do dia (F3 do Master
 * Blueprint). Lê a view `coach_priority_queue`, que hoje cruza apenas
 * fontes sobre ALUNOS: coach_fatigue_alerts ('fatigue') e check-ins com
 * pedido de atenção prioritária ainda sem feedback ('checkin_urgent').
 * A cobrança da plataforma saiu daqui — vive no Perfil / aba Financeiro.
 * 100% leitura — nenhuma escrita acontece aqui.
 */

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { sb } from "@/integrations/supabase/untyped";
import { fetchCheckinMarks } from "@/lib/coachCheckinMarks";
import { AlertTriangle, ChevronDown, ChevronUp, LifeBuoy, ListChecks, RotateCcw, Wallet, X } from "lucide-react";
import { Private } from "@/components/coach/PrivacyMode";
import { sortPriorityQueue, formatMrvGroups } from "@/lib/coachPriorityQueue";
import type { StudentLite } from "@/hooks/useCoachStudents";

type QueueSeverity = "critical" | "warning" | "info";
export type QueueSource = "fatigue" | "checkin_urgent" | "payment_overdue";

interface QueueRow {
  source_id: string;
  coach_id: string;
  student_id: string | null;
  source: QueueSource;
  severity: QueueSeverity;
  title: string;
  message: string;
  suggested_action: string | null;
  context: Record<string, unknown> | null;
  reference_at: string;
}

interface Props {
  /** Título do cartão. */
  title?: string;
  coachId: string;
  students: StudentLite[];
  onSelectStudent?: (studentId: string, source: QueueSource) => void;
}

const SOURCE_ICON: Record<QueueSource, typeof AlertTriangle> = {
  fatigue: AlertTriangle,
  checkin_urgent: LifeBuoy,
  payment_overdue: Wallet,
};

const dismissedKey = (coachId: string) => `coach-queue-dismissed:${coachId}`;
const collapsedKey = (coachId: string) => `coach-queue-collapsed:${coachId}`;

function readDismissed(coachId: string): string[] {
  try {
    const raw = localStorage.getItem(dismissedKey(coachId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function PriorityQueuePanel({ coachId, students, onSelectStudent, title = "Fila de prioridade do dia" }: Props) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!coachId) return;
    setDismissed(readDismissed(coachId));
    setCollapsed(localStorage.getItem(collapsedKey(coachId)) === "1");
  }, [coachId]);

  const persistDismissed = (next: string[]) => {
    setDismissed(next);
    try { localStorage.setItem(dismissedKey(coachId), JSON.stringify(next)); } catch { /* ignore */ }
  };

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem(collapsedKey(coachId), next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  };

  const { data, isLoading } = useQuery({
    queryKey: ["coach-priority-queue", coachId],
    enabled: !!coachId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb
        .from("coach_priority_queue")
        .select("source_id, coach_id, student_id, source, severity, title, message, suggested_action, context, reference_at")
        .eq("coach_id", coachId);
      if (error) throw error;
      const queue = (data as QueueRow[]) ?? [];
      // A visão só olha o texto do feedback: tira o "atenção urgente" já respondido pelo protocolo.
      const urgentIds = queue.filter((r) => r.source === "checkin_urgent" && r.student_id).map((r) => r.student_id as string);
      const marks = await fetchCheckinMarks(urgentIds, coachId);
      return queue.filter((r) => {
        if (r.source !== "checkin_urgent" || !r.student_id) return true;
        const handledAt = marks.get(r.student_id)?.handledAt;
        return !handledAt || new Date(r.reference_at).getTime() > new Date(handledAt).getTime();
      });
    },
  });

  if (isLoading) return null;

  const all = sortPriorityQueue(data ?? []);
  const dismissedSet = new Set(dismissed);
  const rows = all.filter((r) => !dismissedSet.has(r.source_id));
  const hiddenCount = all.length - rows.length;

  if (all.length === 0) return null;

  const nameById = new Map(students.map((s) => [s.id, s.name]));

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <ListChecks className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold text-foreground">{title}</p>
        <span className="text-xs text-muted-foreground ml-auto">{rows.length}</span>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => persistDismissed([])}
            className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1"
            title="Restaurar itens ocultados"
          >
            <RotateCcw className="w-3 h-3" /> {hiddenCount}
          </button>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          className="p-1 rounded-md text-muted-foreground hover:text-primary hover:bg-accent transition-colors"
          title={collapsed ? "Expandir fila" : "Minimizar fila"}
        >
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>
      {!collapsed && rows.length === 0 && (
        <p className="px-4 py-3 text-xs text-muted-foreground">Tudo em dia — nenhum item pendente na fila.</p>
      )}
      {!collapsed && rows.length > 0 && (
      <div className="divide-y divide-border max-h-80 overflow-y-auto">
        {rows.map((r) => {
          const Icon = SOURCE_ICON[r.source] ?? AlertTriangle;
          const sevCls =
            r.severity === "critical" ? "text-red-500" :
            r.severity === "warning" ? "text-amber-500" :
            "text-sky-500";
          const studentName = r.student_id ? nameById.get(r.student_id) : undefined;
          const mrvGroups = r.title === "Volume acima do limite" ? formatMrvGroups(r.context) : [];
          const clickable = !!r.student_id && !!onSelectStudent;
          return (
            <div key={r.source_id} className="flex items-start">
            <button
              type="button"
              disabled={!clickable}
              onClick={() => {
                if (r.student_id && onSelectStudent) onSelectStudent(r.student_id, r.source);
              }}
              className={`flex-1 text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                clickable ? "hover:bg-accent/50 cursor-pointer" : "cursor-default"
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${sevCls}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-semibold text-foreground">{r.title}</p>
                  {studentName && <Private className="text-xs text-muted-foreground">— {studentName}</Private>}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{r.message}</p>
                {mrvGroups.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {mrvGroups.map((g) => (
                      <span
                        key={g.label}
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md border border-red-500/30 bg-red-500/10 text-red-500"
                      >
                        {g.label} · {g.series} séries
                      </span>
                    ))}
                  </div>
                )}
                {r.suggested_action && (
                  <p className="text-[11px] text-primary mt-1 font-medium">Sugestão: {r.suggested_action}</p>
                )}
              </div>
            </button>
            <button
              type="button"
              onClick={() => persistDismissed([...dismissed, r.source_id])}
              className="p-2 mt-2 mr-2 rounded-md text-muted-foreground hover:text-destructive hover:bg-accent transition-colors shrink-0"
              title="Marcar como lido e ocultar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}

export default PriorityQueuePanel;
