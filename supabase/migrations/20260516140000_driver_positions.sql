-- Live driver GPS for customer map (Supabase Realtime)
CREATE TABLE public.driver_positions (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  leg_id uuid REFERENCES public.legs(id) ON DELETE SET NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  accuracy_meters double precision,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX driver_positions_leg_id_idx ON public.driver_positions(leg_id);
CREATE INDEX driver_positions_updated_idx ON public.driver_positions(updated_at DESC);

ALTER TABLE public.driver_positions ENABLE ROW LEVEL SECURITY;

CREATE POLICY driver_positions_admin ON public.driver_positions
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY driver_positions_driver_upsert ON public.driver_positions
FOR ALL TO authenticated
USING (user_id = auth.uid() AND public.is_driver())
WITH CHECK (
  user_id = auth.uid()
  AND public.is_driver()
  AND (
    leg_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.leg_assignments la
      WHERE la.leg_id = driver_positions.leg_id AND la.driver_id = auth.uid()
    )
  )
);

CREATE POLICY driver_positions_customer_read ON public.driver_positions
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND EXISTS (
    SELECT 1 FROM public.leg_assignments la
    JOIN public.legs l ON l.id = la.leg_id
    JOIN public.journeys j ON j.id = l.journey_id
    WHERE la.driver_id = driver_positions.user_id
      AND j.customer_id = auth.uid()
      AND driver_positions.leg_id = l.id
      AND l.status IN (
        'driver_assigned',
        'en_route_to_pickup',
        'arrived',
        'passenger_on_board'
      )
  )
);

ALTER PUBLICATION supabase_realtime ADD TABLE public.driver_positions;
ALTER TABLE public.driver_positions REPLICA IDENTITY FULL;
