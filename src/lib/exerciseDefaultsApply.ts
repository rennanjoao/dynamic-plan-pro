// src/lib/exerciseDefaultsApply.ts
//
// "Aplicar aos treinos ativos" da observação/áudio padrão (tela "Minhas
// observações padrão"). Opcional e nunca automático: o coach vê a prévia
// (quais alunos, quantos exercícios) e escolhe quem recebe.
//
// Regras:
//  - só protocolos ATIVOS de alunos com vínculo ativo;
//  - só exercícios desse exercício (gifKey ou nome) com a Obs VAZIA ou IGUAL à
//    padrão antiga; Obs escrita à mão não é mexida (o mesmo vale para o áudio);
//  - aluno SEM rascunho aberto: publica a mudança (save_protocol_with_plan, com
//    a revisão atual; fica no histórico de versões);
//  - aluno COM rascunho aberto: a mudança entra só no rascunho (publicar agora
//    apagaria o rascunho); chega ao aluno quando o coach publicar.

import { sb } from "@/integrations/supabase/untyped";
import { exerciseNoteKeys } from "@/hooks/useExerciseNotes";
import { ProtocolPayloadSchema } from "@/lib/protocolSchema";
import { buildSaveProtocolArgs } from "@/lib/protocolSave";

type Row = Record<string, unknown>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = { from: (t: string) => any; rpc: (fn: string, args: Row) => any };

export interface DefaultChange {
  /** Chaves do exercício (gifKey e nome normalizado). */
  keys: string[];
  oldNotes: string | null;
  newNotes: string | null;
  oldAudio: string | null;
  newAudio: string | null;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Aplica a mudança num payload. Devolve o novo payload e quantos exercícios mudaram. */
export function applyDefaultToPayload(payload: Row, change: DefaultChange): { payload: Row; count: number } {
  const keys = new Set(change.keys);
  const newNotes = str(change.newNotes);
  const oldNotes = str(change.oldNotes);
  const newAudio = str(change.newAudio);
  const oldAudio = str(change.oldAudio);
  let count = 0;
  const workouts = Array.isArray(payload.workouts) ? (payload.workouts as Row[]) : [];
  const nextWorkouts = workouts.map((w) => {
    const exercises = Array.isArray(w?.exercises) ? (w.exercises as Row[]) : [];
    let touched = false;
    const nextExercises = exercises.map((ex) => {
      if (!ex || typeof ex !== "object") return ex;
      const exKeys = exerciseNoteKeys({ name: str(ex.name), gifKey: str(ex.gifKey) || null });
      if (!exKeys.some((k) => keys.has(k))) return ex;
      const patch: Row = {};
      const curNotes = str(ex.notes);
      if (newNotes && curNotes !== newNotes && (!curNotes || curNotes === oldNotes)) patch.notes = newNotes;
      const curAudio = str(ex.audioPath);
      if (newAudio && curAudio !== newAudio && (!curAudio || curAudio === oldAudio)) patch.audioPath = newAudio;
      if (!Object.keys(patch).length) return ex;
      count += 1;
      touched = true;
      return { ...ex, ...patch };
    });
    return touched ? { ...w, exercises: nextExercises } : w;
  });
  return { payload: count ? { ...payload, workouts: nextWorkouts } : payload, count };
}

export interface ApplyTarget {
  studentId: string;
  name: string;
  protocolId: string;
  protocolName: string;
  revision: number;
  active: boolean;
  /** draft: há rascunho aberto, a mudança entra só nele. publish: publica já. */
  mode: "draft" | "publish";
  count: number;
  payload: Row;
}

/** Prévia: quem tem o exercício num protocolo ativo e quantos exercícios mudariam. */
export async function planApplyDefault(coachId: string, change: DefaultChange, client: Client = sb): Promise<ApplyTarget[]> {
  const { data: links, error: lErr } = await client
    .from("coach_students").select("student_id").eq("coach_id", coachId).eq("status", "active");
  if (lErr) throw lErr;
  const ids = ((links ?? []) as Row[]).map((r) => String(r.student_id));
  if (!ids.length) return [];

  const { data: protos, error } = await client
    .from("protocols")
    .select("id, student_id, payload, revision, name, active, updated_at")
    .eq("coach_id", coachId)
    .in("student_id", ids)
    .eq("is_template", false)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  // O protocolo mais recente de cada aluno (o mesmo que o construtor abre), se estiver ativo.
  const latest = new Map<string, Row>();
  for (const p of (protos ?? []) as Row[]) {
    const sid = String(p.student_id);
    if (!latest.has(sid)) latest.set(sid, p);
  }
  const actives = [...latest.values()].filter((p) => p.active === true);
  if (!actives.length) return [];

  const { data: drafts, error: dErr } = await client
    .from("protocol_drafts").select("protocol_id, payload").in("protocol_id", actives.map((p) => String(p.id)));
  if (dErr) throw dErr;
  const draftBy = new Map<string, Row>(((drafts ?? []) as Row[]).map((d) => [String(d.protocol_id), (d.payload as Row) ?? {}]));

  const { data: profiles } = await client.from("profiles").select("user_id, full_name, email").in("user_id", actives.map((p) => String(p.student_id)));
  const nameBy = new Map<string, string>(((profiles ?? []) as Row[]).map((r) => [String(r.user_id), str(r.full_name) || str(r.email) || "Aluno"]));

  const out: ApplyTarget[] = [];
  for (const p of actives) {
    const draft = draftBy.get(String(p.id));
    const base = (draft ?? (p.payload as Row) ?? {}) as Row;
    const { payload, count } = applyDefaultToPayload(JSON.parse(JSON.stringify(base)), change);
    if (!count) continue;
    out.push({
      studentId: String(p.student_id),
      name: nameBy.get(String(p.student_id)) ?? "Aluno",
      protocolId: String(p.id),
      protocolName: str(p.name),
      revision: Number(p.revision ?? 0),
      active: true,
      mode: draft ? "draft" : "publish",
      count,
      payload,
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
}

export type ApplyResult = { studentId: string; name: string; ok: true; mode: ApplyTarget["mode"] } | { studentId: string; name: string; ok: false; error: string };

export async function applyDefaultToTarget(coachId: string, t: ApplyTarget, client: Client = sb): Promise<ApplyResult> {
  try {
    const checked = ProtocolPayloadSchema.safeParse(t.payload);
    if (!checked.success) return { studentId: t.studentId, name: t.name, ok: false, error: "o protocolo ficou inválido" };
    const { error } = await client.rpc("save_protocol_with_plan", buildSaveProtocolArgs({
      protocolId: t.protocolId,
      studentId: t.studentId,
      coachId,
      name: t.protocolName || `Protocolo — ${t.name}`,
      payload: checked.data,
      active: t.active,
      asDraft: t.mode === "draft",
      expectedRevision: t.revision,
    }));
    if (error) {
      const msg = String(error.message ?? error);
      return { studentId: t.studentId, name: t.name, ok: false, error: /revision conflict/i.test(msg) ? "o protocolo mudou agora há pouco; abra a prévia de novo" : msg };
    }
    return { studentId: t.studentId, name: t.name, ok: true, mode: t.mode };
  } catch (e) {
    return { studentId: t.studentId, name: t.name, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
