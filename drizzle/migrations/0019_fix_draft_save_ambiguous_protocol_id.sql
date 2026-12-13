DO $$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'save_protocol_with_plan';
  IF d IS NOT NULL AND position('ON CONFLICT (protocol_id)' in d) > 0 THEN
    d := replace(d, 'ON CONFLICT (protocol_id)', 'ON CONFLICT ON CONSTRAINT protocol_drafts_pkey');
    EXECUTE d;
  END IF;
END $$;