// Nota privada do coach sobre o aluno (coach_student_notes). O aluno nunca vê:
// fica numa tabela só do coach, fora do protocolo.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sb } from "@/integrations/supabase/untyped";

export const STUDENT_NOTE_MAX = 2000;
const qk = (coachId: string | null, studentId: string | null) => ["coach-student-note", coachId, studentId] as const;

export type StudentPrivateNote = { notes: string; updatedAt: string | null } | null;

export function describeStudentNoteError(error: { code?: string; message?: string } | null | undefined): string {
  const code = error?.code ?? "";
  const msg = error?.message ?? "";
  if (code === "PGRST205" || code === "42P01" || /schema cache|does not exist/i.test(msg)) {
    return "A nota privada ainda não existe no banco. Falta rodar o SQL de atualização.";
  }
  if (code === "42501" || /row-level security/i.test(msg)) return "Sem permissão para salvar a nota deste aluno.";
  return msg ? `Não foi possível salvar a nota: ${msg}` : "Não foi possível salvar a nota.";
}

export function useStudentPrivateNote(coachId: string | null, studentId: string | null) {
  return useQuery<StudentPrivateNote>({
    queryKey: qk(coachId, studentId),
    enabled: !!coachId && !!studentId,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await sb
        .from("coach_student_notes")
        .select("notes, updated_at")
        .eq("coach_id", coachId)
        .eq("student_id", studentId)
        .maybeSingle();
      if (error) throw new Error(describeStudentNoteError(error));
      return data ? { notes: String(data.notes ?? ""), updatedAt: data.updated_at ?? null } : null;
    },
  });
}

export function useSaveStudentPrivateNote(coachId: string | null, studentId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (text: string): Promise<StudentPrivateNote> => {
      if (!coachId || !studentId) throw new Error("Coach ou aluno não identificado.");
      const notes = text.trim();
      if (notes.length > STUDENT_NOTE_MAX) throw new Error(`A nota aceita até ${STUDENT_NOTE_MAX} caracteres.`);
      if (!notes) {
        const { error } = await sb.from("coach_student_notes").delete().eq("coach_id", coachId).eq("student_id", studentId);
        if (error) throw new Error(describeStudentNoteError(error));
        return null;
      }
      const { data, error } = await sb
        .from("coach_student_notes")
        .upsert({ coach_id: coachId, student_id: studentId, notes }, { onConflict: "coach_id,student_id" })
        .select("notes, updated_at")
        .maybeSingle();
      if (error) throw new Error(describeStudentNoteError(error));
      return { notes, updatedAt: data?.updated_at ?? new Date().toISOString() };
    },
    onSuccess: (saved) => qc.setQueryData(qk(coachId, studentId), saved),
  });
}
