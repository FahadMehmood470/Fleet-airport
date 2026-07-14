-- Link fulfilled customer requests to legs + sync journey status from leg progress.

ALTER TABLE public.customer_requests
  ADD COLUMN IF NOT EXISTS fulfilled_leg_id uuid REFERENCES public.legs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fulfilled_at timestamptz;

CREATE INDEX IF NOT EXISTS customer_requests_unfulfilled_idx
  ON public.customer_requests (journey_id)
  WHERE status = 'approved' AND fulfilled_leg_id IS NULL;

CREATE OR REPLACE FUNCTION public.sync_journey_status_from_legs(p_journey_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_leg_count int;
  v_completed_count int;
  v_active_count int;
  v_next_status public.journey_status;
  v_current_status public.journey_status;
BEGIN
  SELECT status INTO v_current_status
  FROM public.journeys
  WHERE id = p_journey_id;

  IF NOT FOUND OR v_current_status = 'cancelled' THEN
    RETURN;
  END IF;

  SELECT
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE status = 'completed')::int,
    COUNT(*) FILTER (
      WHERE status IN (
        'driver_assigned',
        'en_route_to_pickup',
        'arrived',
        'passenger_on_board'
      )
    )::int
  INTO v_leg_count, v_completed_count, v_active_count
  FROM public.legs
  WHERE journey_id = p_journey_id
    AND status <> 'cancelled';

  IF v_leg_count = 0 THEN
    RETURN;
  END IF;

  IF v_completed_count = v_leg_count THEN
    v_next_status := 'completed';
  ELSIF v_active_count > 0 OR v_completed_count > 0 THEN
    v_next_status := 'in_progress';
  ELSE
    v_next_status := 'confirmed';
  END IF;

  IF v_next_status IS DISTINCT FROM v_current_status THEN
    UPDATE public.journeys
    SET status = v_next_status, updated_at = now()
    WHERE id = p_journey_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_journey_status_from_legs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.sync_journey_status_from_legs(COALESCE(NEW.journey_id, OLD.journey_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS legs_sync_journey_status ON public.legs;
CREATE TRIGGER legs_sync_journey_status
AFTER INSERT OR UPDATE OF status OR DELETE ON public.legs
FOR EACH ROW
EXECUTE FUNCTION public.trg_sync_journey_status_from_legs();

-- Backfill journey statuses for existing data.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT id FROM public.journeys WHERE status <> 'cancelled' LOOP
    PERFORM public.sync_journey_status_from_legs(r.id);
  END LOOP;
END;
$$;
