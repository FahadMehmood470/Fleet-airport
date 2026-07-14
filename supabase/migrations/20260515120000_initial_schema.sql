-- Fleet Airport base schema (reconstructed for fresh projects + secure RLS)
-- Project: traybgperdtzvthjaolc

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE public.country_code AS ENUM ('GB', 'SA');
CREATE TYPE public.invoice_status AS ENUM ('draft', 'finalized', 'invoiced');
CREATE TYPE public.journey_status AS ENUM (
  'draft',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled'
);
CREATE TYPE public.leg_status AS ENUM (
  'scheduled',
  'driver_assigned',
  'en_route_to_pickup',
  'arrived',
  'passenger_on_board',
  'completed',
  'cancelled',
  'no_show'
);
CREATE TYPE public.leg_type AS ENUM (
  'airport_to_hotel',
  'hotel_to_hotel',
  'hotel_to_airport',
  'extra'
);
CREATE TYPE public.request_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE public.user_role AS ENUM ('admin', 'customer', 'driver');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  full_name text NOT NULL,
  email text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.driver_profiles (
  id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  home_country public.country_code,
  is_on_duty boolean NOT NULL DEFAULT false,
  license_number text
);

CREATE TABLE public.vehicles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country public.country_code NOT NULL,
  make_model text NOT NULL,
  registration text NOT NULL,
  capacity integer NOT NULL DEFAULT 4,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country, registration)
);

CREATE TABLE public.journeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles (id),
  created_by uuid REFERENCES public.profiles (id),
  country public.country_code NOT NULL,
  status public.journey_status NOT NULL DEFAULT 'draft',
  invoice_status public.invoice_status NOT NULL DEFAULT 'draft',
  reference_code text,
  notes text,
  trip_start date,
  trip_end date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX journeys_reference_code_uidx
  ON public.journeys (reference_code)
  WHERE reference_code IS NOT NULL;

CREATE TABLE public.flights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL UNIQUE REFERENCES public.journeys (id) ON DELETE CASCADE,
  flight_number text NOT NULL,
  airline text,
  departure_airport text,
  arrival_airport text,
  flight_status text NOT NULL DEFAULT 'scheduled',
  scheduled_departure timestamptz,
  scheduled_arrival timestamptz,
  estimated_departure timestamptz,
  estimated_arrival timestamptz,
  actual_arrival timestamptz,
  pickup_buffer_minutes integer NOT NULL DEFAULT 30,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.legs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES public.journeys (id) ON DELETE CASCADE,
  sequence integer NOT NULL,
  leg_type public.leg_type NOT NULL,
  status public.leg_status NOT NULL DEFAULT 'scheduled',
  scheduled_at timestamptz NOT NULL,
  pickup_address text NOT NULL,
  dropoff_address text NOT NULL,
  pickup_lat double precision,
  pickup_lng double precision,
  dropoff_lat double precision,
  dropoff_lng double precision,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (journey_id, sequence)
);

CREATE TABLE public.leg_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  leg_id uuid NOT NULL UNIQUE REFERENCES public.legs (id) ON DELETE CASCADE,
  driver_id uuid NOT NULL REFERENCES public.profiles (id),
  vehicle_id uuid NOT NULL REFERENCES public.vehicles (id),
  assigned_by uuid REFERENCES public.profiles (id),
  assigned_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.charge_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES public.journeys (id) ON DELETE CASCADE,
  leg_id uuid REFERENCES public.legs (id) ON DELETE SET NULL,
  description text NOT NULL,
  amount numeric(12, 2) NOT NULL,
  currency text NOT NULL DEFAULT 'GBP',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.customer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journey_id uuid NOT NULL REFERENCES public.journeys (id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.profiles (id),
  request_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status public.request_status NOT NULL DEFAULT 'pending',
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER journeys_set_updated_at
BEFORE UPDATE ON public.journeys
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER legs_set_updated_at
BEFORE UPDATE ON public.legs
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.set_journey_reference_code()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.reference_code IS NULL OR btrim(NEW.reference_code) = '' THEN
    NEW.reference_code := 'J-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER journeys_set_reference_code
BEFORE INSERT ON public.journeys
FOR EACH ROW EXECUTE FUNCTION public.set_journey_reference_code();

-- Role helpers (SECURITY DEFINER to avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'::public.user_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_driver()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'driver'::public.user_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_customer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'customer'::public.user_role
  );
$$;

-- Prevent privilege escalation via profiles.role self-update
CREATE OR REPLACE FUNCTION public.enforce_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.role IS DISTINCT FROM NEW.role
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not allowed to change role';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_enforce_role_change
BEFORE UPDATE OF role ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_role_change();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leg_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.charge_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_requests ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY profiles_admin ON public.profiles
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY profiles_select_own ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

CREATE POLICY profiles_update_own ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Driver profiles
CREATE POLICY driver_profiles_admin ON public.driver_profiles
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY driver_profiles_select_own ON public.driver_profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

CREATE POLICY driver_profiles_update_own ON public.driver_profiles
FOR UPDATE TO authenticated
USING (id = auth.uid() AND public.is_driver())
WITH CHECK (id = auth.uid() AND public.is_driver());

-- Vehicles
CREATE POLICY vehicles_admin ON public.vehicles
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY vehicles_driver_select ON public.vehicles
FOR SELECT TO authenticated
USING (
  public.is_driver()
  AND EXISTS (
    SELECT 1 FROM public.leg_assignments la
    WHERE la.vehicle_id = vehicles.id AND la.driver_id = auth.uid()
  )
);

-- Journeys
CREATE POLICY journeys_admin ON public.journeys
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY journeys_customer ON public.journeys
FOR SELECT TO authenticated
USING (public.is_customer() AND customer_id = auth.uid());

CREATE POLICY journeys_driver ON public.journeys
FOR SELECT TO authenticated
USING (
  public.is_driver()
  AND EXISTS (
    SELECT 1 FROM public.legs l
    JOIN public.leg_assignments la ON la.leg_id = l.id
    WHERE l.journey_id = journeys.id AND la.driver_id = auth.uid()
  )
);

-- Flights
CREATE POLICY flights_admin ON public.flights
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY flights_customer ON public.flights
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND EXISTS (
    SELECT 1 FROM public.journeys j
    WHERE j.id = flights.journey_id AND j.customer_id = auth.uid()
  )
);

CREATE POLICY flights_driver ON public.flights
FOR SELECT TO authenticated
USING (
  public.is_driver()
  AND EXISTS (
    SELECT 1 FROM public.legs l
    JOIN public.leg_assignments la ON la.leg_id = l.id
    WHERE l.journey_id = flights.journey_id AND la.driver_id = auth.uid()
  )
);

-- Legs
CREATE POLICY legs_admin ON public.legs
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY legs_customer ON public.legs
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND EXISTS (
    SELECT 1 FROM public.journeys j
    WHERE j.id = legs.journey_id AND j.customer_id = auth.uid()
  )
);

CREATE POLICY legs_driver ON public.legs
FOR SELECT TO authenticated
USING (
  public.is_driver()
  AND EXISTS (
    SELECT 1 FROM public.leg_assignments la
    WHERE la.leg_id = legs.id AND la.driver_id = auth.uid()
  )
);

-- Leg assignments
CREATE POLICY leg_assignments_admin ON public.leg_assignments
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY leg_assignments_driver_select ON public.leg_assignments
FOR SELECT TO authenticated
USING (public.is_driver() AND driver_id = auth.uid());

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

-- Charge lines
CREATE POLICY charge_lines_admin ON public.charge_lines
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY charge_lines_customer ON public.charge_lines
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND EXISTS (
    SELECT 1 FROM public.journeys j
    WHERE j.id = charge_lines.journey_id AND j.customer_id = auth.uid()
  )
);

-- Customer requests
CREATE POLICY customer_requests_admin ON public.customer_requests
FOR ALL TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY customer_requests_customer ON public.customer_requests
FOR ALL TO authenticated
USING (public.is_customer() AND requested_by = auth.uid())
WITH CHECK (
  public.is_customer()
  AND requested_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.journeys j
    WHERE j.id = customer_requests.journey_id AND j.customer_id = auth.uid()
  )
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
