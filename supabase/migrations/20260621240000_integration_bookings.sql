-- Idempotent inbound bookings from external systems (e.g. Leadtracker).

create table if not exists public.integration_bookings (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_invoice_id text not null,
  journey_id uuid not null references public.journeys (id) on delete cascade,
  source_payload jsonb,
  created_at timestamptz not null default now(),
  constraint integration_bookings_source_invoice_unique unique (source, source_invoice_id)
);

create index if not exists integration_bookings_journey_idx
  on public.integration_bookings (journey_id);

alter table public.integration_bookings enable row level security;

-- Staff can read integration links; writes go through service role only.
drop policy if exists "integration_bookings_select_staff" on public.integration_bookings;
create policy "integration_bookings_select_staff"
  on public.integration_bookings
  for select
  to authenticated
  using (public.is_admin());

alter table public.journeys
  add column if not exists external_source text,
  add column if not exists external_reference text;
