-- Regras de financeiro (decisões do Rennan, 28/11):
--  1) O prazo do plano começa na 1ª abertura do protocolo pelo aluno (não no pagamento).
--  2) Fim da cobrança automática de R$ 0 ao responder a anamnese.
-- Sem multa/juros: o sistema nunca cobrou; só o texto do contrato mudou (app).

ALTER TABLE public.coach_finances
  ADD COLUMN IF NOT EXISTS period_deferred boolean NOT NULL DEFAULT false;

-- (2) Anamnese não gera mais cobrança. Função vira no-op e qualquer gatilho que a use é removido.
DO $$
DECLARE t record;
BEGIN
  FOR t IN
    SELECT tg.tgname, c.relname, n.nspname
      FROM pg_trigger tg
      JOIN pg_class c ON c.oid = tg.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_proc p ON p.oid = tg.tgfoid
     WHERE NOT tg.tgisinternal AND p.proname = 'handle_anamnesis_billing'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I.%I', t.tgname, t.nspname, t.relname);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.handle_anamnesis_billing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  RETURN NEW;
END;
$f$;

-- Cobranças de R$ 0 "automáticas" ainda pendentes não servem para nada: remove.
DELETE FROM public.coach_finances
 WHERE status = 'pending' AND COALESCE(amount, 0) = 0 AND COALESCE(amount_cents, 0) = 0
   AND description = 'Mensalidade Consultoria (Automática)';

-- (1) apply_paid_charge: adia o início do prazo quando o aluno ainda não abriu o protocolo.
CREATE OR REPLACE FUNCTION public.apply_paid_charge(p_finance_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  f coach_finances%ROWTYPE;
  s student_subscriptions%ROWTYPE;
  v_kind text;
  v_cycle integer;
  v_prev_end date;
  v_base date;
  v_end date;
  v_partner uuid;
  v_rate integer;
  v_rows integer;
  v_commission boolean := false;
  v_name text;
  v_defer boolean;
BEGIN
  SELECT * INTO f FROM coach_finances WHERE id = p_finance_id FOR UPDATE;
  IF NOT FOUND OR f.status <> 'paid' OR f.applied_at IS NOT NULL THEN
    RETURN jsonb_build_object('applied', false);
  END IF;

  v_kind := COALESCE(f.charge_kind, 'coaching');

  IF f.subscription_id IS NOT NULL AND v_kind <> 'one_off' THEN
    SELECT * INTO s FROM student_subscriptions WHERE id = f.subscription_id FOR UPDATE;
    IF FOUND THEN
      v_cycle := COALESCE(f.plan_cycle_months, s.cycle_months, 1);
      SELECT max(period_end) INTO v_prev_end FROM coach_finances
       WHERE subscription_id = s.id AND status = 'paid' AND id <> f.id AND period_end IS NOT NULL;
      IF v_prev_end IS NULL AND s.status IN ('active', 'overdue') THEN
        v_prev_end := s.next_due_date;
      END IF;
      -- Primeiro pagamento de consultoria de quem ainda não abriu nenhum protocolo: o prazo só
      -- começa na 1ª abertura (start_deferred_periods, chamada por mark_protocol_viewed).
      v_defer := v_kind = 'coaching' AND v_prev_end IS NULL AND NOT EXISTS (
        SELECT 1 FROM protocols p
         WHERE p.student_id = f.student_id AND COALESCE(p.is_template, false) = false
           AND p.student_first_viewed_at IS NOT NULL);
      IF v_defer THEN
        v_base := NULL;
        v_end := NULL;
      ELSE
        v_base := GREATEST(public.sp_today(), COALESCE(v_prev_end, public.sp_today()));
        v_end := (v_base + make_interval(months => v_cycle))::date;
      END IF;

      UPDATE coach_finances SET period_start = v_base, period_end = v_end, period_deferred = COALESCE(v_defer, false) WHERE id = f.id;
      UPDATE student_subscriptions
         SET status = 'active',
             next_due_date = v_end,
             plan_slug = COALESCE(f.plan_slug, s.plan_slug),
             plan_name = COALESCE(f.plan_name_snapshot, s.plan_name),
             price_cents = COALESCE(f.amount_cents, s.price_cents),
             cycle_months = v_cycle,
             plan_kind = CASE WHEN v_kind = 'access' THEN 'access' ELSE 'coaching' END,
             payment_method = COALESCE(f.payment_method, s.payment_method),
             payment_source = COALESCE(f.source, s.payment_source),
             provider = COALESCE(f.provider, s.provider),
             external_transaction_id = COALESCE(f.mercado_pago_payment_id, f.external_id, s.external_transaction_id)
       WHERE id = s.id;
    END IF;

    -- Comissão da parceira: só no 1º pagamento de consultoria do aluno.
    IF v_kind = 'coaching' THEN
      SELECT pa.partner_id, pp.commission_rate_bp INTO v_partner, v_rate
        FROM partner_attributions pa
        JOIN partner_profiles pp ON pp.user_id = pa.partner_id AND pp.status = 'active'
       WHERE pa.student_id = f.student_id;
    END IF;
    IF v_partner IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM partner_commissions WHERE student_id = f.student_id AND eligible
    ) THEN
      INSERT INTO partner_commissions (student_id, partner_id, coach_id, subscription_id, gross_amount_cents,
                                       commission_rate_bp, commission_amount_cents, eligible, status)
      VALUES (f.student_id, v_partner, f.coach_id, f.subscription_id, COALESCE(f.amount_cents, 0),
              v_rate, round(COALESCE(f.amount_cents, 0) * v_rate / 10000.0)::integer, true, 'available')
      ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS v_rows = ROW_COUNT;
      v_commission := v_rows > 0;
      UPDATE partner_attributions SET locked = true WHERE student_id = f.student_id;
    END IF;
  END IF;

  IF v_kind = 'one_off' THEN
    SELECT COALESCE(NULLIF(trim(sp.full_name), ''), 'Aluno') INTO v_name
      FROM student_profiles sp WHERE sp.user_id = f.student_id;
    INSERT INTO coach_notifications (coach_id, student_id, student_name, context, message)
    VALUES (f.coach_id, f.student_id, COALESCE(v_name, 'Aluno'), 'Pagamento',
            'Pagamento confirmado: ' || f.description || '. Faça o ajuste do aluno.');
  END IF;

  UPDATE coach_finances SET applied_at = now() WHERE id = f.id;
  RETURN jsonb_build_object('applied', true, 'period_end', v_end, 'commission_created', v_commission);
END;
$$;

-- Inicia os prazos adiados (chamada só por mark_protocol_viewed).
CREATE OR REPLACE FUNCTION public.start_deferred_periods(p_student uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  f coach_finances%ROWTYPE;
  s student_subscriptions%ROWTYPE;
  v_cycle integer;
  v_base date;
  v_end date;
  v_prev_end date;
BEGIN
  FOR f IN
    SELECT * FROM coach_finances
     WHERE student_id = p_student AND status = 'paid' AND period_deferred
       AND subscription_id IS NOT NULL
     ORDER BY paid_at NULLS LAST
     FOR UPDATE
  LOOP
    SELECT * INTO s FROM student_subscriptions WHERE id = f.subscription_id FOR UPDATE;
    IF NOT FOUND THEN
      UPDATE coach_finances SET period_deferred = false WHERE id = f.id;
      CONTINUE;
    END IF;
    v_cycle := COALESCE(f.plan_cycle_months, s.cycle_months, 1);
    v_base := GREATEST(public.sp_today(), COALESCE(v_prev_end, public.sp_today()));
    v_end := (v_base + make_interval(months => v_cycle))::date;
    UPDATE coach_finances SET period_start = v_base, period_end = v_end, period_deferred = false WHERE id = f.id;
    UPDATE student_subscriptions SET next_due_date = v_end, status = 'active' WHERE id = s.id;
    v_prev_end := v_end;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.start_deferred_periods(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_deferred_periods(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.apply_paid_charge(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_paid_charge(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_protocol_viewed(p_protocol_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.protocols
     SET student_first_viewed_at = now()
   WHERE id = p_protocol_id
     AND student_id = auth.uid()
     AND student_first_viewed_at IS NULL;
  IF FOUND THEN
    PERFORM public.start_deferred_periods(auth.uid());
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_protocol_viewed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_protocol_viewed(uuid) TO authenticated;
