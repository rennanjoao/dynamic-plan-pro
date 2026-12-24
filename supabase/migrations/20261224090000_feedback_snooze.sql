-- Adiar o alerta de check-in atrasado (pedido do Rennan, 24/12): a aluna está
-- com muitos dias sem check-in, mas o coach quer dar mais alguns dias antes
-- de o painel marcar "Atenção"/"Crítico". Até a data abaixo (inclusive, dia de
-- São Paulo) o selo de atraso fica "Em dia" no painel do coach. Não altera o
-- limite de dias configurado nem apaga nada: passou a data, o alerta volta.
ALTER TABLE public.coach_students
  ADD COLUMN IF NOT EXISTS feedback_snoozed_until date;

COMMENT ON COLUMN public.coach_students.feedback_snoozed_until IS
  'Até este dia (inclusive) o painel do coach não marca atraso de check-in para o aluno.';
