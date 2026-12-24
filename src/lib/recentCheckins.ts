/**
 * recentCheckins.ts — check-ins recentes de vários alunos numa consulta só.
 *
 * O teto (3 por aluno) é global: quem envia muito check-in ocupa o espaço de
 * quem não envia há tempo, que então aparecia sem "último check-in" e com o
 * atraso contado errado. Quando o teto estoura, busca de novo só quem ficou de
 * fora.
 */
import { sb } from "@/integrations/supabase/untyped";

export interface RecentCheckin {
  student_id: string;
  coach_id: string | null;
  submitted_at: string;
  updated_at: string | null;
  payload: Record<string, unknown> | null;
  coach_feedback: string | null;
}

const PER_STUDENT = 3;

export async function fetchRecentCheckins(studentIds: string[], coachId: string): Promise<RecentCheckin[]> {
  const out: RecentCheckin[] = [];
  let remaining = studentIds;
  while (remaining.length > 0) {
    const limit = remaining.length * PER_STUDENT;
    const { data } = await sb
      .from("check_ins")
      .select("student_id, coach_id, submitted_at, updated_at, payload, coach_feedback")
      .in("student_id", remaining)
      // Registros anteriores ao trigger podem não ter coach_id. Como os alunos
      // já pertencem ao vínculo ativo, esses legados entram como fallback sem
      // misturar check-ins de outro coach identificado.
      .or(`coach_id.eq.${coachId},coach_id.is.null`)
      .order("submitted_at", { ascending: false })
      .limit(limit);
    const rows = (data ?? []) as RecentCheckin[];
    out.push(...rows);
    if (rows.length < limit) break;
    // Cada volta cheia traz pelo menos um aluno novo, então o laço termina.
    const seen = new Set(rows.map((r) => r.student_id));
    remaining = remaining.filter((id) => !seen.has(id));
  }
  return out;
}
