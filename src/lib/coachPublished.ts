/**
 * coachPublished.ts — quando o coach publicou treino/dieta de cada aluno.
 *
 * Serve à regra "publicar o protocolo depois do check-in conta como resposta"
 * (ver coachPending.ts). Não precisa de coluna nova: cada publicação de um
 * protocolo que já existia grava uma linha em `protocol_versions` (feita pela
 * RPC `save_protocol_with_plan`), e a 1ª publicação é o `created_at` do
 * próprio protocolo. Rascunhos ficam em `protocol_drafts` e NÃO contam.
 *
 * Só olha os últimos 90 dias: check-in mais antigo que isso não cobra resposta.
 * Falha de rede nunca derruba a tela: sem o dado, vale só o feedback escrito.
 */
import { sb } from "@/integrations/supabase/untyped";

const WINDOW_DAYS = 90;

type Row = { student_id: string; created_at: string };

function newest(map: Map<string, string>, studentId: string, iso: string) {
  const prev = map.get(studentId);
  if (!prev || new Date(iso).getTime() > new Date(prev).getTime()) map.set(studentId, iso);
}

/** Última publicação por aluno (id → ISO). `coachId` opcional: sem ele, a RLS limita ao coach logado. */
export async function fetchLastPublishByStudent(
  studentIds: string[],
  coachId?: string | null,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (studentIds.length === 0) return out;
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
  try {
    let versions = sb
      .from("protocol_versions")
      .select("student_id, created_at")
      .in("student_id", studentIds)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5000);
    let created = sb
      .from("protocols")
      .select("student_id, created_at")
      .in("student_id", studentIds)
      .eq("is_template", false)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5000);
    if (coachId) {
      versions = versions.eq("coach_id", coachId);
      created = created.eq("coach_id", coachId);
    }
    const [{ data: v }, { data: c }] = await Promise.all([versions, created]);
    ((v ?? []) as Row[]).forEach((r) => newest(out, r.student_id, r.created_at));
    ((c ?? []) as Row[]).forEach((r) => newest(out, r.student_id, r.created_at));
  } catch (e) {
    console.warn("[coachPublished] sem data de publicação, vale só o feedback escrito", e instanceof Error ? e.message : e);
  }
  return out;
}

export async function fetchLastPublishForStudent(studentId: string): Promise<string | null> {
  return (await fetchLastPublishByStudent([studentId])).get(studentId) ?? null;
}
