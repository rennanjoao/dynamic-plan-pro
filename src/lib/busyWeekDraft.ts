/**
 * busyWeekDraft.ts — rascunho da Semana Corrida enquanto o coach edita.
 *
 * Antes, a Semana Corrida só existia na memória da tela: trocar de aba do
 * protocolo, voltar para a lista ou recarregar perdia tudo. Agora vai para:
 *  - o aparelho (localStorage), a cada alteração — rede de segurança imediata;
 *  - o banco (busy_week_drafts, privado do coach) — para continuar em outro aparelho.
 * Na abertura vale o mais recente. Nada disso chega ao aluno: só o Salvar libera.
 * Best-effort: sem a tabela (migration não aplicada) fica só o local.
 */
import { sb } from "@/integrations/supabase/untyped";
import type { BusyKind, BusyWeekPayload } from "@/lib/busyWeek";

export interface BusyWeekDraft {
  planId: string | null;
  planName: string;
  kind: BusyKind;
  payload: BusyWeekPayload;
  planSyncedAt?: string | null;
  /** updated_at da Semana Corrida salva quando o rascunho começou (null = ainda não existia). */
  baseUpdatedAt: string | null;
  savedAt: number;
}

const TABLE = "busy_week_drafts";
let remoteUnavailable = false;
type PgErr = { code?: string; message?: string } | null | undefined;
function markIfMissing(error: PgErr) {
  if (!error) return;
  if (error.code === "PGRST205" || error.code === "42P01" ||
      /could not find the table|relation .* does not exist/i.test(error.message ?? "")) remoteUnavailable = true;
}
/** Só para testes. */
export function __resetBusyDraftRemote() { remoteUnavailable = false; }

const localKey = (coachId: string, studentId: string) => `busy_week_draft:${coachId}:${studentId}`;

export function readLocalBusyDraft(coachId: string, studentId: string): BusyWeekDraft | null {
  try {
    const raw = localStorage.getItem(localKey(coachId, studentId));
    if (!raw) return null;
    const d = JSON.parse(raw) as BusyWeekDraft;
    return d?.payload ? d : null;
  } catch { return null; }
}

export function writeLocalBusyDraft(coachId: string, studentId: string, d: BusyWeekDraft) {
  try { localStorage.setItem(localKey(coachId, studentId), JSON.stringify(d)); } catch { /* quota/privado */ }
}

export async function fetchRemoteBusyDraft(coachId: string, studentId: string): Promise<BusyWeekDraft | null> {
  if (remoteUnavailable) return null;
  try {
    const { data, error } = await sb.from(TABLE).select("draft, updated_at")
      .eq("coach_id", coachId).eq("student_id", studentId).maybeSingle();
    markIfMissing(error);
    if (error || !data?.draft?.payload) return null;
    const at = data.updated_at ? new Date(data.updated_at).getTime() : NaN;
    return { ...(data.draft as BusyWeekDraft), savedAt: Number.isNaN(at) ? (data.draft.savedAt ?? 0) : Math.max(at, data.draft.savedAt ?? 0) };
  } catch { return null; }
}

export async function saveRemoteBusyDraft(coachId: string, studentId: string, d: BusyWeekDraft): Promise<boolean> {
  if (remoteUnavailable) return false;
  try {
    const { error } = await sb.from(TABLE).upsert({ coach_id: coachId, student_id: studentId, draft: d }, { onConflict: "coach_id,student_id" });
    markIfMissing(error);
    return !error;
  } catch { return false; }
}

/** Apaga o rascunho (local e banco) — depois de salvar ou descartar. */
export async function clearBusyDraft(coachId: string, studentId: string): Promise<void> {
  try { localStorage.removeItem(localKey(coachId, studentId)); } catch { /* ignore */ }
  if (remoteUnavailable) return;
  try {
    const { error } = await sb.from(TABLE).delete().eq("coach_id", coachId).eq("student_id", studentId);
    markIfMissing(error);
  } catch { /* best-effort */ }
}

export function newestBusyDraft(a: BusyWeekDraft | null, b: BusyWeekDraft | null): BusyWeekDraft | null {
  if (!a) return b;
  if (!b) return a;
  return (b.savedAt ?? 0) > (a.savedAt ?? 0) ? b : a;
}
