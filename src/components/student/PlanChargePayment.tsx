/**
 * Pagamento de uma cobrança em aberto: PIX, cartão pelo WhatsApp e, quando a
 * cobrança é de um plano configurado, o link direto (checkout com o aceite do
 * contrato antes, se faltar).
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { BillingPayment, type BillingPaymentProps } from "@/components/student/BillingPayment";
import { useMyStudentSubscription, useStudentPlanCatalog } from "@/hooks/useStudentPlans";
import { usePlanCheckout } from "@/hooks/usePlanCheckout";
import { fetchMyPlanQuotes } from "@/lib/studentAccess";
import type { CatalogPlanLike } from "@/lib/serviceContract";
import { toCents } from "@/lib/studentPlans";

export interface OpenCharge {
  id: string;
  amount: number;
  amount_cents?: number | null;
  due_date: string | null;
  plan_slug?: string | null;
  subscription_id?: string | null;
  plan_name_snapshot?: string | null;
  plan_cycle_months?: number | null;
}

interface Props {
  userId: string;
  charge: OpenCharge;
  /** Já carregada pela tela; sem ela, busca a chave do treinador. */
  pixKey?: string | null;
  pixHint?: BillingPaymentProps["pixHint"];
  /** Modo espelho: o coach vê o botão, mas não abre checkout pelo aluno. */
  preview?: boolean;
}

export function PlanChargePayment({ userId, charge, pixKey, pixHint, preview }: Props) {
  const hasPlan = !!(charge.plan_slug || charge.subscription_id);

  const { data: coachPix = null } = useQuery({
    queryKey: ["my-coach-pix", userId],
    enabled: pixKey === undefined,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<string | null> => {
      const { data: link } = await supabase.from("coach_students").select("coach_id").eq("student_id", userId).eq("status", "active").maybeSingle();
      if (!link?.coach_id) return null;
      const { data } = await supabase.from("profiles").select("pix_key").eq("user_id", link.coach_id).maybeSingle();
      return data?.pix_key?.trim() || null;
    },
  });

  const { data: sub } = useMyStudentSubscription(hasPlan ? userId : null);
  const { data: catalog = [] } = useStudentPlanCatalog(sub?.coach_id ?? null);
  const { data: quotes = null } = useQuery({
    queryKey: ["my-plan-quotes", userId],
    enabled: hasPlan,
    staleTime: 60_000,
    queryFn: fetchMyPlanQuotes,
  });
  // Tabela do contrato: preços de tabela (o desconto aparece como linha própria).
  const contractCatalog: CatalogPlanLike[] = quotes
    ? quotes.map((q) => ({ slug: q.slug, name: q.name, price_cents: q.list_cents, duration_months: q.duration_months, kind: q.kind }))
    : catalog;
  const { busy, pay, contractDialog } = usePlanCheckout(userId, contractCatalog);

  const cents = charge.amount_cents ?? toCents(Number(charge.amount));
  const slug = charge.plan_slug ?? (charge.subscription_id ? sub?.plan_slug ?? null : null);
  const known = catalog.find((p) => p.slug === slug) ?? quotes?.find((q) => q.slug === slug);
  const plan = slug
    ? {
        slug,
        name: charge.plan_name_snapshot ?? known?.name ?? sub?.plan_name ?? "Plano",
        duration_months: charge.plan_cycle_months ?? known?.duration_months ?? sub?.cycle_months ?? 1,
        kind: known?.kind ?? "coaching",
      }
    : null;

  return (
    <>
      <BillingPayment
        userId={userId}
        pixKey={pixKey === undefined ? coachPix : pixKey}
        amount={cents / 100}
        dueDate={charge.due_date}
        pixHint={pixHint}
        direct={hasPlan ? {
          busy: busy === "pending",
          // Cobrança ligada só à assinatura: espera o plano carregar para não pular o contrato.
          disabled: preview || (!charge.plan_slug && sub === undefined),
          onPay: () => void pay({ finance_id: charge.id }, "pending", plan, cents),
        } : null}
      />
      {contractDialog}
    </>
  );
}
