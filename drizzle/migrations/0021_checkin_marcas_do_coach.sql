-- Marcas do coach sobre o check-in de cada aluno (vínculo coach_students).
--
-- feedback_handled_at: envio do check-in mais novo que o coach já respondeu
--   publicando o protocolo (sem precisar escrever feedback). Check-ins enviados
--   até esse instante não cobram resposta; os enviados depois continuam cobrando.
-- feedback_snoozed_until: até este dia o coach adiou o check-in do aluno (sem
--   alerta de atraso no painel, no app do aluno e nos e-mails de lembrete).
ALTER TABLE public.coach_students
  ADD COLUMN IF NOT EXISTS feedback_handled_at timestamptz,
  ADD COLUMN IF NOT EXISTS feedback_snoozed_until date;
--> statement-breakpoint
-- Preenchimento único: quem já teve o protocolo publicado depois do check-in
-- deixa de aparecer como "esperando resposta". Rascunhos não geram linha em
-- protocol_versions; protocolo inativo (cópia ainda não publicada) não conta.
UPDATE public.coach_students AS cs
SET feedback_handled_at = p.last_publish
FROM (
  SELECT x.coach_id, x.student_id, max(x.at) AS last_publish
  FROM (
    SELECT coach_id, student_id, created_at AS at FROM public.protocol_versions
    UNION ALL
    SELECT coach_id, student_id, created_at FROM public.protocols
    WHERE is_template = false AND active
  ) AS x
  GROUP BY x.coach_id, x.student_id
) AS p
WHERE cs.coach_id = p.coach_id
  AND cs.student_id = p.student_id
  AND cs.status = 'active'
  AND cs.feedback_handled_at IS NULL;
