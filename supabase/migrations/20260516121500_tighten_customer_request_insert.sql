-- Tightens customer_requests: customers may INSERT/SELECT own rows; no UPDATE/DELETE.
DROP POLICY IF EXISTS customer_requests_customer ON public.customer_requests;

CREATE POLICY customer_requests_customer_insert ON public.customer_requests
FOR INSERT TO authenticated
WITH CHECK (
  public.is_customer()
  AND requested_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.journeys j
    WHERE j.id = customer_requests.journey_id AND j.customer_id = auth.uid()
  )
);

CREATE POLICY customer_requests_customer_select ON public.customer_requests
FOR SELECT TO authenticated
USING (
  public.is_customer()
  AND requested_by = auth.uid()
);
