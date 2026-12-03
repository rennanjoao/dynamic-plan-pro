// Aluno pausado pelo coach (coach_students.paused_at): a IA não gasta análise
// com ele quando é o PRÓPRIO aluno que dispara (check-in, fotos, anamnese,
// recado do dia). Se o coach clica para gerar, gera normalmente.
// Sem a migração aplicada (RPC ausente), nada é pausado.

// deno-lint-ignore no-explicit-any
type Admin = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };

export async function skipAiForPausedStudent(admin: Admin, studentId: string, callerId: string): Promise<boolean> {
  if (callerId !== studentId) return false;
  try {
    const { data, error } = await admin.rpc("student_ai_paused", { p_student: studentId });
    return !error && data === true;
  } catch {
    return false;
  }
}
