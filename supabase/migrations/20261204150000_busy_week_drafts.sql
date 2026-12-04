-- Rascunho da Semana Corrida (pedido do Rennan, 04/12): ao sair do construtor,
-- trocar de aba ou de aparelho, as alterações não salvas da Semana Corrida se
-- perdiam. Fica num lugar privado do coach (o aluno não lê), como o rascunho
-- do protocolo (protocol_drafts); só vira Semana Corrida do aluno no Salvar.
CREATE TABLE IF NOT EXISTS public.busy_week_drafts (
  coach_id uuid NOT NULL,
  student_id uuid NOT NULL,
  draft jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coach_id, student_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.busy_week_drafts TO authenticated;
GRANT ALL ON public.busy_week_drafts TO service_role;
ALTER TABLE public.busy_week_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coach manages own busy week drafts" ON public.busy_week_drafts;
CREATE POLICY "Coach manages own busy week drafts"
  ON public.busy_week_drafts FOR ALL TO authenticated
  USING (coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (coach_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));

DROP TRIGGER IF EXISTS update_busy_week_drafts_updated_at ON public.busy_week_drafts;
CREATE TRIGGER update_busy_week_drafts_updated_at
  BEFORE UPDATE ON public.busy_week_drafts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
