-- Pausar aluno (pedido do Rennan, 03/12): o aluno pausou a consultoria ou saiu,
-- mas continua no painel. Enquanto pausado:
--   • não entra no radar de alertas (fila de prioridade, alertas de treino,
--     notificação de check-in) — via student_alerts_muted;
--   • a IA não gasta análise com ele quando é o aluno que dispara
--     (resumo do check-in, fotos, anamnese, recado do dia) — via student_ai_paused;
--   • não recebe e-mail de lembrete de check-in.
-- O acesso do aluno ao app não muda aqui (isso continua com o Financeiro).

ALTER TABLE public.coach_students
  ADD COLUMN IF NOT EXISTS paused_at timestamptz,
  ADD COLUMN IF NOT EXISTS paused_reason text;

-- Plano "só acesso" (regra antiga) OU aluno pausado pelo coach.
CREATE OR REPLACE FUNCTION public.student_alerts_muted(p_coach uuid, p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM student_subscriptions ss
     WHERE ss.student_id = p_student AND ss.coach_id = p_coach
       AND ss.status IN ('active', 'pending', 'overdue') AND ss.plan_kind = 'access'
  ) OR EXISTS (
    SELECT 1 FROM coach_students cs
     WHERE cs.coach_id = p_coach AND cs.student_id = p_student
       AND cs.status = 'active' AND cs.paused_at IS NOT NULL
  );
$$;

-- O aluno está pausado com o coach ativo dele? (edge functions de IA)
CREATE OR REPLACE FUNCTION public.student_ai_paused(p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM coach_students cs
     WHERE cs.student_id = p_student AND cs.status = 'active' AND cs.paused_at IS NOT NULL
  );
$$;

-- Coach pausa/retoma o próprio aluno (admin também pode).
CREATE OR REPLACE FUNCTION public.set_student_paused(p_student_id uuid, p_paused boolean, p_reason text DEFAULT NULL)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE v_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'não autenticado' USING ERRCODE = '42501'; END IF;
  UPDATE coach_students
     SET paused_at = CASE WHEN p_paused THEN COALESCE(paused_at, now()) ELSE NULL END,
         paused_reason = CASE WHEN p_paused THEN NULLIF(left(trim(COALESCE(p_reason, '')), 200), '') ELSE NULL END
   WHERE student_id = p_student_id
     AND status = 'active'
     AND (coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role))
  RETURNING paused_at INTO v_at;
  IF NOT FOUND THEN RAISE EXCEPTION 'não autorizado' USING ERRCODE = '42501'; END IF;
  RETURN v_at;
END;
$f$;

REVOKE ALL ON FUNCTION public.student_alerts_muted(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.student_alerts_muted(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.student_ai_paused(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.student_ai_paused(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.set_student_paused(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_student_paused(uuid, boolean, text) TO authenticated;
