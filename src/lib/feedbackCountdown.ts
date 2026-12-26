/**
 * Contagem para o próximo check-in: a mesma base para o aviso da tela inicial
 * (FeedbackCountdownAlert) e para a linha "Check-in" da nova tela.
 */
import { supabase } from "@/integrations/supabase/client";

export const feedbackCountdownKey = (userId: string) => ["student-feedback-countdown", userId] as const;

export interface FeedbackCountdownData {
  lastCheckin: string | null;
  firstOpened: string | null;
}

export async function fetchFeedbackCountdown(userId: string): Promise<FeedbackCountdownData> {
  const [{ data: ci }, { data: proto }] = await Promise.all([
    supabase
      .from("check_ins")
      .select("submitted_at")
      .eq("student_id", userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (supabase as any)
      .from("protocols")
      .select("student_first_viewed_at")
      .eq("student_id", userId)
      .not("student_first_viewed_at", "is", null)
      .order("student_first_viewed_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    lastCheckin: ci?.submitted_at ?? null,
    firstOpened: (proto as { student_first_viewed_at?: string | null } | null)?.student_first_viewed_at ?? null,
  };
}

export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86_400_000);
}

/** null = a contagem ainda não começou (protocolo nunca aberto). */
export function checkinStatus(
  data: FeedbackCountdownData | undefined,
  warningDays = 14,
  snoozedUntil?: string | null,
): { label: string; ratio: number; late: boolean } | null {
  const daysOpened = daysSince(data?.firstOpened);
  if (daysOpened == null) return null;
  const days = daysSince(data?.lastCheckin) ?? daysOpened;
  const left = warningDays - days;
  if (left > 1) return { label: `Em ${left} dias`, ratio: Math.max(days, 0) / warningDays, late: false };
  if (snoozedUntil) return { label: "Adiado", ratio: 1, late: false };
  if (left === 1) return { label: "Amanhã", ratio: 1, late: false };
  if (left === 0) return { label: "É hoje", ratio: 1, late: false };
  return { label: "Atrasado", ratio: 1, late: true };
}
