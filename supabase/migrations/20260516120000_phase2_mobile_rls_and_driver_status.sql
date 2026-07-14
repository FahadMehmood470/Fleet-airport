-- Controlled leg status updates for assigned drivers + customer visibility
-- Applied to project mqtjvnbfzowjvtlvosjj

CREATE OR REPLACE FUNCTION public.driver_update_leg_status(p_leg_id uuid, p_status public.leg_status)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current public.leg_status;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'driver'
  ) THEN
    RAISE EXCEPTION 'not a driver';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.leg_assignments
    WHERE leg_id = p_leg_id AND driver_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'leg not assigned to you';
  END IF;

  SELECT status INTO v_current
  FROM public.legs
  WHERE id = p_leg_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'leg not found';
  END IF;

  -- Allowed driver advances only (mirrors driver app ADVANCE map)
  IF NOT (
    (v_current = 'driver_assigned' AND p_status = 'en_route_to_pickup')
    OR (v_current = 'en_route_to_pickup' AND p_status = 'arrived')
    OR (v_current = 'arrived' AND p_status = 'passenger_on_board')
    OR (v_current = 'passenger_on_board' AND p_status = 'completed')
  ) THEN
    RAISE EXCEPTION 'invalid status transition from % to %', v_current, p_status;
  END IF;

  UPDATE public.legs
  SET status = p_status, updated_at = now()
  WHERE id = p_leg_id;
END;
$$;

REVOKE ALL ON FUNCTION public.driver_update_leg_status(uuid, public.leg_status) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_update_leg_status(uuid, public.leg_status) TO authenticated;

DROP POLICY IF EXISTS leg_assignments_customer_select ON public.leg_assignments;
CREATE POLICY leg_assignments_customer_select ON public.leg_assignments
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND EXISTS (
    SELECT 1 FROM public.legs l
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE l.id = leg_assignments.leg_id AND j.customer_id = auth.uid()
  )
);

DROP POLICY IF EXISTS profiles_driver_for_customer_journey ON public.profiles;
CREATE POLICY profiles_driver_for_customer_journey ON public.profiles
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND role = 'driver'
  AND EXISTS (
    SELECT 1 FROM public.leg_assignments la
    JOIN public.legs l ON l.id = la.leg_id
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE la.driver_id = profiles.id AND j.customer_id = auth.uid()
  )
);

DROP POLICY IF EXISTS vehicles_customer_assigned ON public.vehicles;
CREATE POLICY vehicles_customer_assigned ON public.vehicles
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND EXISTS (
    SELECT 1 FROM public.leg_assignments la
    JOIN public.legs l ON l.id = la.leg_id
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE la.vehicle_id = vehicles.id AND j.customer_id = auth.uid()
  )
);
