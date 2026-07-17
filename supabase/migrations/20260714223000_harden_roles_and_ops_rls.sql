-- Harden role changes (block self-elevation) and split ops writes from staff reads.
-- Accountants keep billing write access; ops mutations require admin/super_admin.

CREATE OR REPLACE FUNCTION public.is_ops_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('super_admin'::public.user_role, 'admin'::public.user_role)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'super_admin'::public.user_role
  );
$$;

-- Only user managers may change roles; never self; only super_admin may assign super_admin.
CREATE OR REPLACE FUNCTION public.enforce_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.role IS DISTINCT FROM NEW.role THEN
    IF NEW.id = auth.uid() THEN
      RAISE EXCEPTION 'not allowed to change own role';
    END IF;

    IF NOT public.can_manage_users() THEN
      RAISE EXCEPTION 'not allowed to change role';
    END IF;

    IF NEW.role = 'super_admin'::public.user_role AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'only super_admin may assign super_admin';
    END IF;

    IF OLD.role = 'super_admin'::public.user_role AND NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'only super_admin may change a super_admin role';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Accountants may only touch invoice_status on journeys (plus updated_at via trigger).
CREATE OR REPLACE FUNCTION public.enforce_accountant_journey_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_role public.user_role;
BEGIN
  SELECT role INTO actor_role FROM public.profiles WHERE id = auth.uid();
  IF actor_role IS DISTINCT FROM 'accountant'::public.user_role THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.reference_code IS DISTINCT FROM OLD.reference_code
     OR NEW.customer_id IS DISTINCT FROM OLD.customer_id
     OR NEW.country IS DISTINCT FROM OLD.country
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.external_reference IS DISTINCT FROM OLD.external_reference
     OR NEW.external_source IS DISTINCT FROM OLD.external_source
     OR NEW.trip_start IS DISTINCT FROM OLD.trip_start
     OR NEW.trip_end IS DISTINCT FROM OLD.trip_end THEN
    RAISE EXCEPTION 'accountants may only update invoice_status on journeys';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_accountant_journey_update ON public.journeys;
CREATE TRIGGER trg_enforce_accountant_journey_update
  BEFORE UPDATE ON public.journeys
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_accountant_journey_update();

-- Split admin FOR ALL policies: staff can read; only ops admins can mutate (except billing).

DROP POLICY IF EXISTS profiles_admin ON public.profiles;
CREATE POLICY profiles_admin_select ON public.profiles
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY profiles_admin_write ON public.profiles
FOR ALL TO authenticated
USING (public.can_manage_users())
WITH CHECK (public.can_manage_users());

DROP POLICY IF EXISTS driver_profiles_admin ON public.driver_profiles;
CREATE POLICY driver_profiles_admin_select ON public.driver_profiles
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY driver_profiles_admin_write ON public.driver_profiles
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

DROP POLICY IF EXISTS vehicles_admin ON public.vehicles;
CREATE POLICY vehicles_admin_select ON public.vehicles
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY vehicles_admin_write ON public.vehicles
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

DROP POLICY IF EXISTS journeys_admin ON public.journeys;
CREATE POLICY journeys_admin_select ON public.journeys
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY journeys_admin_insert ON public.journeys
FOR INSERT TO authenticated
WITH CHECK (public.is_ops_admin());
CREATE POLICY journeys_admin_update ON public.journeys
FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());
CREATE POLICY journeys_admin_delete ON public.journeys
FOR DELETE TO authenticated
USING (public.is_ops_admin());

DROP POLICY IF EXISTS flights_admin ON public.flights;
CREATE POLICY flights_admin_select ON public.flights
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY flights_admin_write ON public.flights
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

DROP POLICY IF EXISTS legs_admin ON public.legs;
CREATE POLICY legs_admin_select ON public.legs
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY legs_admin_write ON public.legs
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

DROP POLICY IF EXISTS leg_assignments_admin ON public.leg_assignments;
CREATE POLICY leg_assignments_admin_select ON public.leg_assignments
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY leg_assignments_admin_write ON public.leg_assignments
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

-- Billing: accountants keep full charge_lines access
DROP POLICY IF EXISTS charge_lines_admin ON public.charge_lines;
CREATE POLICY charge_lines_admin ON public.charge_lines
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS customer_requests_admin ON public.customer_requests;
CREATE POLICY customer_requests_admin_select ON public.customer_requests
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY customer_requests_admin_write ON public.customer_requests
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

DROP POLICY IF EXISTS driver_positions_admin ON public.driver_positions;
CREATE POLICY driver_positions_admin_select ON public.driver_positions
FOR SELECT TO authenticated
USING (public.is_admin());
CREATE POLICY driver_positions_admin_write ON public.driver_positions
FOR ALL TO authenticated
USING (public.is_ops_admin())
WITH CHECK (public.is_ops_admin());

-- Own-profile updates must not change role (defense in depth)
CREATE OR REPLACE FUNCTION public.enforce_own_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id = auth.uid() AND OLD.role IS DISTINCT FROM NEW.role THEN
    -- Role changes are handled by enforce_profile_role_change; block self always.
    RAISE EXCEPTION 'not allowed to change own role';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_own_profile_update ON public.profiles;
CREATE TRIGGER trg_enforce_own_profile_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_own_profile_update();

REVOKE ALL ON FUNCTION public.is_ops_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_ops_admin() FROM anon;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_ops_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
