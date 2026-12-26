/**
 * Novo painel do Coach: fila de hoje, atalhos e filtros da lista.
 *
 * Só organiza e mostra. A lista, os filtros e todas as ações continuam no
 * CoachDashboard, que as entrega prontas.
 */
import type { ReactNode } from "react";
import { BookmarkCheck, CalendarClock, ChevronRight, UserPlus } from "lucide-react";
import { Private, usePrivacyMode } from "@/components/coach/PrivacyMode";
import { waitingLabel } from "@/lib/coachPending";
import type { StudentListFilter, StudentStatus } from "@/hooks/useCoachStudents";

const MAX_AWAITING = 5;
const MAX_LATE = 4;

interface Props {
  loading: boolean;
  stats: { total: number; critical: number; warning: number; ok: number; awaitingReply: number; paused: number };
  /** Mostra um grupo na lista de baixo. */
  onFilter: (f: StudentListFilter) => void;
  /** Quem espera resposta, do que espera há mais tempo. */
  awaiting: StudentStatus[];
  /** Todos os alunos; a fila separa os que estão em atraso crítico. */
  students: StudentStatus[];
  onReply: (s: StudentStatus) => void;
  onStart: () => void;
  onOpen: (s: StudentStatus) => void;
  onSnooze: (s: StudentStatus) => void;
  onInvite: () => void;
  onBusyWeek: () => void;
  onDefaults: () => void;
  canInvite: boolean;
  /** Fila de prioridade (fadiga e pedidos urgentes). */
  priority: ReactNode;
}

/** Em atraso crítico e sem check-in para responder (quem espera já está acima). */
function lateStudents(students: StudentStatus[]): StudentStatus[] {
  return students
    .filter((s) => s.alertLevel === "critical" && !s.awaitingReply && !s.pausedAt)
    .sort((a, b) => b.daysSinceLastFeedback - a.daysSinceLastFeedback);
}

export function CoachFilterChips({ stats, filter, loading, onFilter }: {
  stats: Props["stats"];
  filter: StudentListFilter;
  loading: boolean;
  onFilter: (f: StudentListFilter) => void;
}) {
  const chips: { id: StudentListFilter; label: string; count?: number }[] = [
    { id: "all", label: "Todos", count: stats.total },
    { id: "awaiting_reply", label: "Esperando resposta", count: stats.awaitingReply },
    { id: "critical", label: "Crítico", count: stats.critical },
    { id: "warning", label: "Atenção", count: stats.warning },
    { id: "ok", label: "Em dia", count: stats.ok },
    { id: "bad_signal", label: "Sinal ruim no check-in" },
    { id: "paused", label: "Pausados", count: stats.paused },
  ];
  return (
    <div className="epc-chips" role="group" aria-label="Filtrar alunos" data-testid="student-filter">
      {chips.map((c) => (
        <button key={c.id} type="button" aria-pressed={filter === c.id} onClick={() => onFilter(c.id)}>
          {c.label}
          {c.count !== undefined && !loading && <b>{c.count}</b>}
        </button>
      ))}
    </div>
  );
}

function Face({ name }: { name: string }) {
  const { privacy } = usePrivacyMode();
  const initials = (name || "Aluno").split(" ").slice(0, 2).map((n) => n[0] || "").join("").toUpperCase();
  return <span className="epc-face" aria-hidden="true">{privacy ? "••" : initials}</span>;
}

export default function CoachHomeTop(props: Props) {
  const { loading, stats, onFilter, awaiting, students, priority } = props;
  const late = lateStudents(students);

  return (
    <>
      <div className="epc-cols">
        <section className="epc-plate" aria-labelledby="epc-queue-title">
          <div className="epc-head">
            <div>
              <h2 id="epc-queue-title">Fila de hoje</h2>
              <p>
                {loading ? "Carregando" : stats.awaitingReply === 0 && late.length === 0
                  ? "Nada pendente"
                  : `${stats.awaitingReply} esperando resposta, ${late.length} em atraso crítico`}
              </p>
            </div>
            {awaiting.length > 0 && (
              <button type="button" className="epc-start" onClick={props.onStart} data-testid="awaiting-start">
                Começar
              </button>
            )}
          </div>

          {loading ? (
            <div className="epc-loading" aria-busy="true"><span /><span /><span /></div>
          ) : awaiting.length === 0 && late.length === 0 ? (
            <p className="epc-empty">
              {stats.total === 0
                ? "Nenhum aluno vinculado ainda. Convide o primeiro pelo atalho Convidar aluno."
                : "Tudo em dia. Ninguém esperando resposta nem em atraso crítico."}
            </p>
          ) : (
            <ul>
              {awaiting.slice(0, MAX_AWAITING).map((s) => (
                <li key={s.id}>
                  <Face name={s.name} />
                  <button type="button" className="epc-who" onClick={() => props.onOpen(s)}>
                    <Private as="span" className="epc-name">{s.name}</Private>
                    <span className="epc-reason is-reply">
                      {s.awaitingReply && s.awaitingReply.count > 1 ? `${s.awaitingReply.count} check-ins` : "Check-in"} esperando
                      {s.awaitingReply ? `, ${waitingLabel(s.awaitingReply.since)}` : ""}
                    </span>
                  </button>
                  <button type="button" className="epc-action is-main" onClick={() => props.onReply(s)}>
                    Responder
                  </button>
                </li>
              ))}
              {stats.awaitingReply > MAX_AWAITING && (
                <li className="epc-more">
                  <button type="button" onClick={() => onFilter("awaiting_reply")}>
                    Ver os {stats.awaitingReply} que esperam resposta <ChevronRight size={14} />
                  </button>
                </li>
              )}
              {late.slice(0, MAX_LATE).map((s) => (
                <li key={s.id}>
                  <Face name={s.name} />
                  <button type="button" className="epc-who" onClick={() => props.onOpen(s)}>
                    <Private as="span" className="epc-name">{s.name}</Private>
                    <span className="epc-reason is-late">
                      {s.lastFeedback ? "Sem check-in" : "Protocolo aberto"} há {s.daysSinceLastFeedback} dias
                    </span>
                  </button>
                  <button type="button" className="epc-action" onClick={() => props.onSnooze(s)}>
                    Adiar
                  </button>
                </li>
              ))}
              {late.length > MAX_LATE && (
                <li className="epc-more">
                  <button type="button" onClick={() => onFilter("critical")}>
                    Ver os {late.length} em atraso crítico <ChevronRight size={14} />
                  </button>
                </li>
              )}
            </ul>
          )}
        </section>

        <div className="epc-side">
          <div className="epc-shortcuts">
            <button type="button" onClick={props.onInvite} disabled={!props.canInvite}>
              <UserPlus size={18} /><span>Convidar aluno</span><ChevronRight size={15} />
            </button>
            <button type="button" onClick={props.onBusyWeek} data-testid="open-busy-week-shortcut">
              <CalendarClock size={18} /><span>Semana corrida</span><ChevronRight size={15} />
            </button>
            <button type="button" onClick={props.onDefaults}>
              <BookmarkCheck size={18} /><span>Observações e áudios padrão</span><ChevronRight size={15} />
            </button>
          </div>
          {priority}
        </div>
      </div>
    </>
  );
}
