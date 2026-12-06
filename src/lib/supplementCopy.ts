// src/lib/supplementCopy.ts
//
// "Copiar de outro aluno" na seção de suplementos do construtor: o coach
// escolhe um aluno, marca os suplementos e eles entram no protocolo que está
// aberto (somando aos atuais ou substituindo). Combos vêm junto quando pelo
// menos 2 itens deles foram copiados. Nada vai para o aluno até publicar.

import { sb } from "@/integrations/supabase/untyped";
import type { ProtocolPayload } from "@/lib/protocolSchema";

type Supp = ProtocolPayload["supplements"][number];
type Combo = ProtocolPayload["supplementCombos"][number];
type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = { from: (t: string) => any };

export const normSuppName = (s: unknown) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export interface StudentSupplements {
  studentId: string;
  name: string;
  supplements: Supp[];
  combos: Combo[];
  /** Veio do rascunho (ainda não publicado). */
  fromDraft: boolean;
}

/** Alunos do coach (menos o aberto) com suplementos no protocolo mais recente (rascunho, se houver). */
export async function loadStudentsWithSupplements(coachId: string, excludeStudentId: string, client: Client = sb): Promise<StudentSupplements[]> {
  const { data: links, error: lErr } = await client.from("coach_students").select("student_id").eq("coach_id", coachId).eq("status", "active");
  if (lErr) throw lErr;
  const ids = ((links ?? []) as Row[]).map((r) => String(r.student_id)).filter((id) => id !== excludeStudentId);
  if (!ids.length) return [];

  const { data: protos, error } = await client
    .from("protocols").select("id, student_id, payload, updated_at")
    .eq("coach_id", coachId).in("student_id", ids).eq("is_template", false)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  const latest = new Map<string, Row>();
  for (const p of (protos ?? []) as Row[]) if (!latest.has(String(p.student_id))) latest.set(String(p.student_id), p);
  if (!latest.size) return [];

  const protoIds = [...latest.values()].map((p) => String(p.id));
  const { data: drafts } = await client.from("protocol_drafts").select("protocol_id, payload").in("protocol_id", protoIds);
  const draftBy = new Map<string, Row>(((drafts ?? []) as Row[]).map((d) => [String(d.protocol_id), (d.payload as Row) ?? {}]));

  const { data: profiles } = await client.from("profiles").select("user_id, full_name, email").in("user_id", [...latest.keys()]);
  const nameBy = new Map<string, string>(((profiles ?? []) as Row[]).map((r) => [String(r.user_id), String(r.full_name || r.email || "Aluno")]));

  const out: StudentSupplements[] = [];
  for (const [sid, p] of latest) {
    const draft = draftBy.get(String(p.id));
    const payload = (draft ?? (p.payload as Row) ?? {}) as Row;
    const supplements = (Array.isArray(payload.supplements) ? payload.supplements : []) as Supp[];
    const named = supplements.filter((s) => String(s?.name ?? "").trim());
    if (!named.length) continue;
    out.push({
      studentId: sid,
      name: nameBy.get(sid) ?? "Aluno",
      supplements,
      combos: (Array.isArray(payload.supplementCombos) ? payload.supplementCombos : []) as Combo[],
      fromDraft: !!draft,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
}

/**
 * Junta os suplementos escolhidos (`picked`: índices em `src.supplements`) ao
 * protocolo aberto. `add` soma aos atuais; `replace` troca tudo. Combos da
 * origem vêm junto quando sobram 2+ itens deles, com os índices refeitos.
 */
export function mergeSupplements(
  base: { supplements: Supp[]; supplementCombos: Combo[] },
  src: { supplements: Supp[]; combos: Combo[] },
  picked: Set<number>,
  mode: "add" | "replace",
): { supplements: Supp[]; supplementCombos: Combo[] } {
  const keepBase = mode === "add";
  const supplements: Supp[] = keepBase ? [...base.supplements] : [];
  const combos: Combo[] = keepBase ? [...base.supplementCombos] : [];
  const offset = supplements.length;
  const map = new Map<number, number>();
  const order = [...picked].filter((i) => src.supplements[i]).sort((a, b) => a - b);
  order.forEach((srcIdx, k) => {
    map.set(srcIdx, offset + k);
    supplements.push(JSON.parse(JSON.stringify(src.supplements[srcIdx])));
  });
  for (const c of src.combos) {
    const idx = (c.supplementIndexes ?? []).map((i) => map.get(i)).filter((i): i is number => i !== undefined);
    if (idx.length >= 2) combos.push({ ...c, supplementIndexes: idx });
  }
  return { supplements, supplementCombos: combos };
}
