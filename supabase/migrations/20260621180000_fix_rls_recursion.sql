-- Break journeys <-> legs RLS recursion by using SECURITY DEFINER ownership helpers.

CREATE OR REPLACE FUNCTION public.customer_owns_journey(p_journey_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.journeys j
    WHERE j.id = p_journey_id
      AND j.customer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.driver_assigned_to_journey(p_journey_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.legs l
    JOIN public.leg_assignments la ON la.leg_id = l.id
    WHERE l.journey_id = p_journey_id
      AND la.driver_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.customer_owns_leg(p_leg_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.legs l
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE l.id = p_leg_id
      AND j.customer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.driver_assigned_to_leg(p_leg_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.leg_assignments la
    WHERE la.leg_id = p_leg_id
      AND la.driver_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.customer_has_assigned_driver(p_driver_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.leg_assignments la
    JOIN public.legs l ON l.id = la.leg_id
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE la.driver_id = p_driver_id
      AND j.customer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.customer_has_assigned_vehicle(p_vehicle_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.leg_assignments la
    JOIN public.legs l ON l.id = la.leg_id
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE la.vehicle_id = p_vehicle_id
      AND j.customer_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.customer_can_read_driver_position(
  p_user_id uuid,
  p_leg_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.legs l
    JOIN public.journeys j ON j.id = l.journey_id
    JOIN public.leg_assignments la ON la.leg_id = l.id
    WHERE l.id = p_leg_id
      AND la.driver_id = p_user_id
      AND j.customer_id = auth.uid()
      AND l.status = ANY (
        ARRAY[
          'driver_assigned'::public.leg_status,
          'en_route_to_pickup'::public.leg_status,
          'arrived'::public.leg_status,
          'passenger_on_board'::public.leg_status
        ]
      )
  );
$$;

DROP POLICY IF EXISTS journeys_driver ON public.journeys;
CREATE POLICY journeys_driver ON public.journeys
FOR SELECT TO authenticated
USING (public.is_driver() AND public.driver_assigned_to_journey(id));

DROP POLICY IF EXISTS legs_customer ON public.legs;
CREATE POLICY legs_customer ON public.legs
FOR SELECT TO authenticated
USING (public.is_customer() AND public.customer_owns_journey(journey_id));

DROP POLICY IF EXISTS legs_driver ON public.legs;
CREATE POLICY legs_driver ON public.legs
FOR SELECT TO authenticated
USING (public.is_driver() AND public.driver_assigned_to_leg(id));

DROP POLICY IF EXISTS leg_assignments_customer_select ON public.leg_assignments;
CREATE POLICY leg_assignments_customer_select ON public.leg_assignments
FOR SELECT TO authenticated
USING (public.is_customer() AND public.customer_owns_leg(leg_id));

DROP POLICY IF EXISTS flights_customer ON public.flights;
CREATE POLICY flights_customer ON public.flights
FOR SELECT TO authenticated
USING (public.is_customer() AND public.customer_owns_journey(journey_id));

DROP POLICY IF EXISTS flights_driver ON public.flights;
CREATE POLICY flights_driver ON public.flights
FOR SELECT TO authenticated
USING (public.is_driver() AND public.driver_assigned_to_journey(journey_id));

DROP POLICY IF EXISTS charge_lines_customer ON public.charge_lines;
CREATE POLICY charge_lines_customer ON public.charge_lines
FOR SELECT TO authenticated
USING (public.is_customer() AND public.customer_owns_journey(journey_id));

DROP POLICY IF EXISTS driver_positions_customer_read ON public.driver_positions;
CREATE POLICY driver_positions_customer_read ON public.driver_positions
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND public.customer_can_read_driver_position(user_id, leg_id)
);

DROP POLICY IF EXISTS profiles_driver_for_customer_journey ON public.profiles;
CREATE POLICY profiles_driver_for_customer_journey ON public.profiles
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND role = 'driver'::public.user_role
  AND public.customer_has_assigned_driver(id)
);

DROP POLICY IF EXISTS vehicles_customer_assigned ON public.vehicles;
CREATE POLICY vehicles_customer_assigned ON public.vehicles
FOR SELECT TO authenticated
USING (public.is_customer() AND public.customer_has_assigned_vehicle(id));
