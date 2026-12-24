/**
 * coachCheckinMarks.ts — marcas que o coach deixa sobre o check-in de um aluno
 * (colunas de `coach_students`):
 *
 *   - `feedback_handled_at`: respondeu publicando o protocolo, sem texto
 *     (ver coachPending.ts). Só a tela do protocolo grava; aplicar observação
 *     padrão ou copiar protocolo em massa NÃO conta como resposta.
 *   - `feedback_snoozed_until`: adiou o check-in até este dia.
 *
 * As colunas são novas: enquanto não existirem no banco, a leitura volta vazia
 * (a tela continua abrindo) e a gravação devolve o erro para quem chamou avisar.
 */
import { sb } from "@/integrations/supabase/untyped";
import { localDateKey } from "@/lib/dateOnly";

export interface CheckinMarks {
  handledAt: string | null;
  /** Só vem preenchido enquanto o adiamento vale (até o próprio dia, inclusive). */
  snoozedUntil: string | null;
}

export function activeSnooze(until: string | null | undefined, today: string = localDateKey()): string | null {
  return until && until >= today ? until : null;
}

type Row = { student_id: string; feedback_handled_at: string | null; feedback_snoozed_until: string | null };

/** Marcas por aluno. Sem `coachId`, a RLS limita ao que o usuário logado enxerga. */
export async function fetchCheckinMarks(
  studentIds: string[],
  coachId?: string | null,
): Promise<Map<string, CheckinMarks>> {
  const out = new Map<string, CheckinMarks>();
  if (studentIds.length === 0) return out;
  try {
    let query = sb
      .from("coach_students")
      .select("student_id, feedback_handled_at, feedback_snoozed_until")
      .in("student_id", studentIds)
      .eq("status", "active");
    if (coachId) query = query.eq("coach_id", coachId);
    const { data, error } = await query;
    if (error) {
      console.warn("[coachCheckinMarks] sem as marcas do coach, vale só o feedback escrito", error.message);
      return out;
    }
    ((data ?? []) as Row[]).forEach((r) => {
      out.set(r.student_id, { handledAt: r.feedback_handled_at ?? null, snoozedUntil: activeSnooze(r.feedback_snoozed_until) });
    });
  } catch (e) {
    console.warn("[coachCheckinMarks] sem as marcas do coach", e instanceof Error ? e.message : e);
  }
  return out;
}

export async function fetchHandledAt(studentId: string): Promise<string | null> {
  return (await fetchCheckinMarks([studentId])).get(studentId)?.handledAt ?? null;
}

/**
 * Marca como respondidos os check-ins enviados até `handledAt` (o envio mais
 * novo que o coach viu; um check-in que chegar depois continua cobrando).
 * Devolve a mensagem de erro, ou null se gravou.
 */
export async function markCheckinsHandled(
  coachId: string,
  studentId: string,
  handledAt: string,
): Promise<string | null> {
  const { error } = await sb
    .from("coach_students")
    .update({ feedback_handled_at: handledAt })
    .eq("coach_id", coachId)
    .eq("student_id", studentId);
  return error ? error.message : null;
}
