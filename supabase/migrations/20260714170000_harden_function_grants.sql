-- Harden trigger search_path + revoke anon EXECUTE on SECURITY DEFINER helpers.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_journey_reference_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.reference_code IS NULL OR btrim(NEW.reference_code) = '' THEN
    NEW.reference_code := 'J-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', r.sig);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM anon', r.sig);
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.driver_update_leg_status(uuid, public.leg_status) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_driver() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_customer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_owns_journey(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_owns_leg(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.driver_assigned_to_journey(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.driver_assigned_to_leg(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_has_assigned_driver(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_has_assigned_vehicle(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.customer_can_read_driver_position(uuid, uuid) TO authenticated;
