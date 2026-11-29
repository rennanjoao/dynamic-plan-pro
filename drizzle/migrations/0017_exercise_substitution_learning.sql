CREATE TABLE public.coach_exercise_substitutions (
  coach_id uuid NOT NULL,
  source_exercise_key text NOT NULL CHECK (length(source_exercise_key) BETWEEN 1 AND 200),
  substitute_exercise_key text NOT NULL CHECK (length(substitute_exercise_key) BETWEEN 1 AND 200),
  confirmation_count integer NOT NULL DEFAULT 1 CHECK (confirmation_count > 0),
  last_confirmed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coach_id, source_exercise_key, substitute_exercise_key),
  CHECK (source_exercise_key <> substitute_exercise_key)
);
GRANT SELECT, INSERT, UPDATE ON public.coach_exercise_substitutions TO authenticated;
GRANT ALL ON public.coach_exercise_substitutions TO service_role;
ALTER TABLE public.coach_exercise_substitutions ENABLE ROW LEVEL SECURITY;
CREATE POLICY substitution_memory_select ON public.coach_exercise_substitutions FOR SELECT TO authenticated
USING (coach_id = (select auth.uid()) AND ((select public.has_role((select auth.uid()), 'coach')) OR (select public.has_role((select auth.uid()), 'admin'))));
CREATE POLICY substitution_memory_insert ON public.coach_exercise_substitutions FOR INSERT TO authenticated
WITH CHECK (coach_id = (select auth.uid()) AND ((select public.has_role((select auth.uid()), 'coach')) OR (select public.has_role((select auth.uid()), 'admin'))));
CREATE POLICY substitution_memory_update ON public.coach_exercise_substitutions FOR UPDATE TO authenticated
USING (coach_id = (select auth.uid()) AND ((select public.has_role((select auth.uid()), 'coach')) OR (select public.has_role((select auth.uid()), 'admin'))))
WITH CHECK (coach_id = (select auth.uid()) AND ((select public.has_role((select auth.uid()), 'coach')) OR (select public.has_role((select auth.uid()), 'admin'))));
CREATE FUNCTION public.confirm_exercise_substitution(p_source_key text, p_substitute_key text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR NOT (public.has_role(v_actor, 'coach') OR public.has_role(v_actor, 'admin')) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  IF p_source_key IS NULL OR p_substitute_key IS NULL OR p_source_key = p_substitute_key
     OR p_source_key !~ '^[a-z0-9_]{1,200}$' OR p_substitute_key !~ '^[a-z0-9_]{1,200}$' THEN
    RAISE EXCEPTION 'Invalid exercise keys' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.exercise_library WHERE exercise_key = p_substitute_key AND file_name IS NOT NULL) THEN
    RAISE EXCEPTION 'Alternative not in exercise library' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.coach_exercise_substitutions AS memory
    (coach_id, source_exercise_key, substitute_exercise_key, confirmation_count, last_confirmed_at)
  VALUES (v_actor, p_source_key, p_substitute_key, 1, now())
  ON CONFLICT ON CONSTRAINT coach_exercise_substitutions_pkey DO UPDATE
  SET confirmation_count = memory.confirmation_count + 1, last_confirmed_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_exercise_substitution(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_exercise_substitution(text, text) TO authenticated;
COMMENT ON TABLE public.coach_exercise_substitutions IS 'Private confirmed alternative preferences; never changes published protocols.';