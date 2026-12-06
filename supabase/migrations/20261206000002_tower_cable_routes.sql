begin;

-- Tower/Main Points table
create table public.tower_points (
  id uuid primary key default gen_random_uuid(),
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  name text not null check (btrim(name) <> ''),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  description text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index tower_points_franchise_idx on public.tower_points(franchise);

-- Cable Routes table - connects tower to DPs or DP to DP
create table public.cable_routes (
  id uuid primary key default gen_random_uuid(),
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  cable_id uuid not null,
  source_type text not null check (source_type in ('tower', 'dp')),
  source_id uuid not null, -- tower_points.id or dps.id
  target_type text not null check (target_type in ('dp')),
  target_id uuid not null, -- dps.id
  route_geometry jsonb not null, -- GeoJSON LineString coordinates [[lng, lat], ...]
  length_meters double precision not null check (length_meters >= 0),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),

  -- Ensure cable belongs to correct franchise
  constraint cable_routes_cable_franchise_fk
    foreign key (cable_id, franchise)
    references public.cables(id, franchise)
    on delete cascade
);

create index cable_routes_franchise_idx on public.cable_routes(franchise);
create index cable_routes_cable_id_idx on public.cable_routes(cable_id);
create index cable_routes_source_idx on public.cable_routes(source_type, source_id);
create index cable_routes_target_idx on public.cable_routes(target_type, target_id);

-- Function to calculate distance between two lat/lng points in meters
create or replace function public.haversine_distance(
  lat1 double precision, lon1 double precision,
  lat2 double precision, lon2 double precision
) returns double precision
language sql
immutable
strict
set search_path = ''
as $$
  select 6371000 * 2 * asin(
    sqrt(
      sin(radians(lat2 - lat1) / 2)^2 +
      cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lon2 - lon1) / 2)^2
    )
  );
$$;

-- Trigger to update updated_at
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger tower_points_updated_at
before update on public.tower_points
for each row execute function public.update_updated_at_column();

create trigger cable_routes_updated_at
before update on public.cable_routes
for each row execute function public.update_updated_at_column();

-- RLS (bypassed via service role)
alter table public.tower_points enable row level security;
alter table public.cable_routes enable row level security;

commit;