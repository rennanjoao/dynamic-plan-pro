-- Pedido do Rennan (04/12/2026), revisão da observação padrão:
--  1) Áudio do coach por exercício: o coach grava um áudio curto (ex.: como
--     fazer a mobilidade) e o aluno ouve no card do exercício. O áudio pode
--     ser o padrão do exercício (vem junto ao puxar o exercício para qualquer
--     aluno), como a observação padrão.
--  2) Nota privada do coach sobre o aluno, no topo do painel de treino e dieta.
--     O aluno NUNCA vê (tabela só do coach; não fica no payload do protocolo).

-- ── 1a) Áudio padrão junto da observação padrão ───────────────────────────
-- A linha agora pode ter só a observação, só o áudio ou os dois.
ALTER TABLE public.coach_exercise_notes
  ADD COLUMN IF NOT EXISTS audio_path text;

ALTER TABLE public.coach_exercise_notes ALTER COLUMN notes DROP NOT NULL;
ALTER TABLE public.coach_exercise_notes DROP CONSTRAINT IF EXISTS coach_exercise_notes_notes_check;
ALTER TABLE public.coach_exercise_notes DROP CONSTRAINT IF EXISTS coach_exercise_notes_notes_len;
ALTER TABLE public.coach_exercise_notes DROP CONSTRAINT IF EXISTS coach_exercise_notes_audio_path_len;
ALTER TABLE public.coach_exercise_notes DROP CONSTRAINT IF EXISTS coach_exercise_notes_not_empty;
ALTER TABLE public.coach_exercise_notes
  ADD CONSTRAINT coach_exercise_notes_notes_len CHECK (notes IS NULL OR length(notes) BETWEEN 1 AND 500),
  ADD CONSTRAINT coach_exercise_notes_audio_path_len CHECK (audio_path IS NULL OR length(audio_path) BETWEEN 1 AND 300),
  ADD CONSTRAINT coach_exercise_notes_not_empty CHECK (notes IS NOT NULL OR audio_path IS NOT NULL);

-- ── 1b) Arquivos de áudio: bucket privado ─────────────────────────────────
-- Caminho: <coach_id>/<arquivo>. O coach grava e apaga os seus; os alunos
-- dele (vínculo em coach_students) só ouvem; admin vê tudo. Até 5 MB, só áudio.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('exercise-audio', 'exercise-audio', false, 5242880, ARRAY['audio/*'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Aluno com vínculo a este coach? (SECURITY DEFINER: não depende do RLS de coach_students.)
CREATE OR REPLACE FUNCTION public.is_student_of_coach(_coach text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.coach_students cs
    WHERE cs.student_id = auth.uid()
      AND cs.coach_id::text = _coach
  );
$$;
REVOKE ALL ON FUNCTION public.is_student_of_coach(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_student_of_coach(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "exercise_audio_coach_insert" ON storage.objects;
CREATE POLICY "exercise_audio_coach_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'exercise-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "exercise_audio_coach_delete" ON storage.objects;
CREATE POLICY "exercise_audio_coach_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'exercise-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "exercise_audio_read" ON storage.objects;
CREATE POLICY "exercise_audio_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'exercise-audio'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_student_of_coach((storage.foldername(name))[1])
      OR public.has_role(auth.uid(), 'admin'::public.app_role)
    )
  );

-- ── 2) Nota privada do coach sobre o aluno ────────────────────────────────
-- Só o coach (com vínculo ativo ou encerrado há até 90 dias, regra da LGPD)
-- lê e escreve. A exclusão de dados do aluno (LGPD) apaga pela coluna student_id.
CREATE TABLE IF NOT EXISTS public.coach_student_notes (
  coach_id uuid NOT NULL,
  student_id uuid NOT NULL,
  notes text NOT NULL CHECK (length(notes) BETWEEN 1 AND 2000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coach_id, student_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.coach_student_notes TO authenticated;
GRANT ALL ON public.coach_student_notes TO service_role;
ALTER TABLE public.coach_student_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coach manages own private student notes" ON public.coach_student_notes;
CREATE POLICY "Coach manages own private student notes"
  ON public.coach_student_notes FOR ALL TO authenticated
  USING (coach_id = auth.uid() AND public.coach_can_see_student(student_id))
  WITH CHECK (coach_id = auth.uid() AND public.coach_can_see_student(student_id));

DROP TRIGGER IF EXISTS update_coach_student_notes_updated_at ON public.coach_student_notes;
CREATE TRIGGER update_coach_student_notes_updated_at
  BEFORE UPDATE ON public.coach_student_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

NOTIFY pgrst, 'reload schema';
