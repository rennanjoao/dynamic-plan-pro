-- Parcerias e planos (pedido do Rennan, 02/12):
--  1) Cada plano do "Meus Planos" define o % de desconto para aluno indicado
--     (1º pagamento) e se gera comissão para a parceira.
--     Padrão: desconto de 10% nos planos de consultoria de 3+ meses (regra antiga)
--     e comissão só no trimestral e no semestral.
--  2) Comissão da parceira só nasce no pagamento de um plano que gera comissão.
--  3) Ordem manual dos planos e dos alunos (arrastar no painel).

-- Cria as colunas e preenche com a regra antiga só na 1ª vez (reexecutar não
-- apaga o que o coach configurou depois).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'student_plan_catalog' AND column_name = 'partner_discount_bp'
  ) THEN
    ALTER TABLE public.student_plan_catalog
      ADD COLUMN partner_discount_bp integer NOT NULL DEFAULT 0
        CONSTRAINT student_plan_catalog_partner_discount_bp_check CHECK (partner_discount_bp BETWEEN 0 AND 10000),
      ADD COLUMN partner_commission boolean NOT NULL DEFAULT false;

    UPDATE public.student_plan_catalog
       SET partner_discount_bp = CASE WHEN kind = 'coaching' AND duration_months >= 3 THEN 1000 ELSE 0 END,
           partner_commission = (kind = 'coaching' AND duration_months IN (3, 6));
  END IF;
END $$;

ALTER TABLE public.coach_students
  ADD COLUMN IF NOT EXISTS sort_order integer;

-- ── Preço do plano para o aluno ───────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.plan_quote(p_student uuid, p_plan_slug text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coach uuid;
  v_plan record;
  v_partner_code text;
  v_first boolean;
  v_disc_bp integer := 0;
  v_final integer;
BEGIN
  SELECT cs.coach_id INTO v_coach
    FROM coach_students cs
   WHERE cs.student_id = p_student AND cs.status = 'active'
   ORDER BY cs.updated_at DESC
   LIMIT 1;
  IF v_coach IS NULL THEN RETURN NULL; END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> p_student AND auth.uid() <> v_coach
     AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'não autorizado' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_plan
    FROM student_plan_catalog p
   WHERE p.slug = p_plan_slug AND p.is_active AND (p.coach_id = v_coach OR p.coach_id IS NULL)
   ORDER BY (p.coach_id IS NULL) ASC
   LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT pa.access_code INTO v_partner_code
    FROM partner_attributions pa
    JOIN partner_profiles pp ON pp.user_id = pa.partner_id AND pp.status = 'active'
   WHERE pa.student_id = p_student;

  -- 1º pagamento = nenhum pagamento anterior (fora ajustes avulsos).
  v_first := NOT EXISTS (
    SELECT 1 FROM coach_finances cf
     WHERE cf.student_id = p_student AND cf.status = 'paid'
       AND COALESCE(cf.charge_kind, '') <> 'one_off'
  );

  -- Desconto de parceria: o % vem do próprio plano ("Meus Planos"), só no 1º pagamento.
  IF v_partner_code IS NOT NULL AND v_first AND v_plan.kind = 'coaching' THEN
    v_disc_bp := LEAST(GREATEST(COALESCE(v_plan.partner_discount_bp, 0), 0), 10000);
  END IF;

  v_final := round(v_plan.price_cents * (10000 - v_disc_bp) / 10000.0)::integer;

  RETURN jsonb_build_object(
    'plan_id', v_plan.id,
    'coach_id', v_coach,
    'slug', v_plan.slug,
    'name', v_plan.name,
    'kind', v_plan.kind,
    'duration_months', v_plan.duration_months,
    'list_cents', v_plan.price_cents,
    'discount_bp', v_disc_bp,
    'discount_cents', v_plan.price_cents - v_final,
    'final_cents', v_final,
    'partner_applied', v_disc_bp > 0,
    'partner_code', v_partner_code
  );
END;
$$;

-- ── Aplica pagamento (comissão só em plano que gera comissão) ─────────────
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
  v_plan_commission boolean;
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

    -- Comissão da parceira: uma por aluno, no 1º pagamento de um plano que gera
    -- comissão (marcado em "Meus Planos"; padrão: trimestral e semestral).
    IF v_kind = 'coaching' THEN
      SELECT p.partner_commission INTO v_plan_commission
        FROM student_plan_catalog p
       WHERE p.slug = f.plan_slug AND (p.coach_id = f.coach_id OR p.coach_id IS NULL)
       ORDER BY (p.coach_id IS NULL) ASC
       LIMIT 1;
      IF v_plan_commission IS NULL THEN
        v_plan_commission := COALESCE(f.plan_cycle_months, v_cycle, 1) IN (3, 6);
      END IF;
    END IF;
    IF v_kind = 'coaching' AND v_plan_commission THEN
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

REVOKE ALL ON FUNCTION public.plan_quote(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.plan_quote(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.apply_paid_charge(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_paid_charge(uuid) TO service_role;

-- ── Ordem dos planos (arrastar em "Meus Planos") ──────────────────────────
CREATE OR REPLACE FUNCTION public.set_plan_order(p_plan_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  UPDATE student_plan_catalog p
     SET sort_order = o.pos, updated_at = now()
    FROM unnest(p_plan_ids) WITH ORDINALITY AS o(id, pos)
   WHERE p.id = o.id AND p.coach_id = auth.uid();
END;
$f$;

-- ── Ordem dos alunos (arrastar em "Organizar") ────────────────────────────
CREATE OR REPLACE FUNCTION public.set_student_order(p_student_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  UPDATE coach_students cs
     SET sort_order = o.pos
    FROM unnest(p_student_ids) WITH ORDINALITY AS o(id, pos)
   WHERE cs.student_id = o.id AND cs.coach_id = auth.uid();
END;
$f$;

REVOKE ALL ON FUNCTION public.set_plan_order(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_plan_order(uuid[]) TO authenticated;
REVOKE ALL ON FUNCTION public.set_student_order(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_student_order(uuid[]) TO authenticated;

-- ── Cancelar comissão ainda não paga (ex.: gerada antes desta regra num mensal) ──
CREATE OR REPLACE FUNCTION public.cancel_partner_commission(p_commission_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE v_rows integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  UPDATE partner_commissions
     SET status = 'canceled'
   WHERE id = p_commission_id
     AND status IN ('pending', 'available')
     AND (coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$f$;

REVOKE ALL ON FUNCTION public.cancel_partner_commission(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_partner_commission(uuid) TO authenticated;

-- ── Chave PIX da parceira (o coach dela cadastra/corrige para pagar a comissão) ──
CREATE OR REPLACE FUNCTION public.set_partner_pix(
  p_partner_id uuid,
  p_pix_type text,
  p_pix_key text,
  p_holder_name text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  IF p_pix_type NOT IN ('cpf', 'cnpj', 'email', 'phone', 'random') THEN
    RAISE EXCEPTION 'tipo de chave PIX inválido' USING ERRCODE = '22023';
  END IF;
  IF length(trim(COALESCE(p_pix_key, ''))) < 3 OR length(trim(p_pix_key)) > 77 THEN
    RAISE EXCEPTION 'chave PIX inválida' USING ERRCODE = '22023';
  END IF;
  UPDATE partner_profiles
     SET pix_type = p_pix_type,
         pix_key = trim(p_pix_key),
         pix_holder_name = NULLIF(trim(COALESCE(p_holder_name, '')), '')
   WHERE user_id = p_partner_id
     AND (coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
  IF NOT FOUND THEN RAISE EXCEPTION 'não autorizado' USING ERRCODE = '42501'; END IF;
END;
$f$;

REVOKE ALL ON FUNCTION public.set_partner_pix(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_partner_pix(uuid, text, text, text) TO authenticated;
