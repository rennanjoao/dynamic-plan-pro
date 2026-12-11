import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Data da 1ª vez que o aluno abriu um protocolo (`protocols.student_first_viewed_at`, a mais antiga).
 * `null` = nunca abriu; `undefined` = ainda carregando ou deu erro (quem usa não deve abrir nada nesse caso).
 * Mesma consulta do alerta de feedback (`FeedbackCountdownAlert`).
 */
export function useFirstProtocolOpenedAt(userId: string | null) {
  return useQuery({
    queryKey: ["student-first-protocol-opened", userId],
    enabled: !!userId,
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<string | null> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any)
        .from("protocols")
        .select("student_first_viewed_at")
        .eq("student_id", userId)
        .eq("is_template", false)
        .not("student_first_viewed_at", "is", null)
        .order("student_first_viewed_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as { student_first_viewed_at?: string | null } | null)?.student_first_viewed_at ?? null;
    },
  });
}
