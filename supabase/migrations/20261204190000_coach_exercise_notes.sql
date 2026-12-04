-- Observação padrão por exercício (pedido do Rennan, 04/12): o coach salva a
-- observação de um exercício (ex.: uma mobilidade) e, ao puxar o mesmo
-- exercício para qualquer aluno, ela já vem preenchida. Privado de cada coach.
CREATE TABLE IF NOT EXISTS public.coach_exercise_notes (
  coach_id uuid NOT NULL,
  exercise_key text NOT NULL,
  notes text NOT NULL CHECK (length(notes) BETWEEN 1 AND 500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coach_id, exercise_key)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_exercise_notes TO authenticated;
GRANT ALL ON public.coach_exercise_notes TO service_role;
ALTER TABLE public.coach_exercise_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coach manages own exercise notes" ON public.coach_exercise_notes;
CREATE POLICY "Coach manages own exercise notes"
  ON public.coach_exercise_notes FOR ALL TO authenticated
  USING (coach_id = auth.uid())
  WITH CHECK (coach_id = auth.uid());

DROP TRIGGER IF EXISTS update_coach_exercise_notes_updated_at ON public.coach_exercise_notes;
CREATE TRIGGER update_coach_exercise_notes_updated_at
  BEFORE UPDATE ON public.coach_exercise_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
