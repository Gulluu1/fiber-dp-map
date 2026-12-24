begin;

alter table public.customers
  add column if not exists route_geometry jsonb,
  add column if not exists route_length_meters numeric;

commit;
