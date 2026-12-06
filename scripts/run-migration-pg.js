const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

const projectRef = 'nnkphsfzjkywmistphog';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Try different pooler host formats
const hosts = [
  `${projectRef}.pooler.supabase.com`,
  `aws-0-us-east-1.pooler.supabase.com`,
  `aws-0-eu-west-1.pooler.supabase.com`,
  `db.${projectRef}.supabase.co`,  // Direct connection (port 5432)
];

const migrationSQL = `
begin;

create table if not exists public.tower_points (
  id uuid primary key default gen_random_uuid(),
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  name text not null check (btrim(name) <> ''),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  description text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists tower_points_franchise_idx on public.tower_points(franchise);

create table if not exists public.cable_routes (
  id uuid primary key default gen_random_uuid(),
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  cable_id uuid not null,
  source_type text not null check (source_type in ('tower', 'dp')),
  source_id uuid not null,
  target_type text not null check (target_type in ('dp')),
  target_id uuid not null,
  route_geometry jsonb not null,
  length_meters double precision not null check (length_meters >= 0),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint cable_routes_cable_franchise_fk
    foreign key (cable_id, franchise)
    references public.cables(id, franchise)
    on delete cascade
);

create index if not exists cable_routes_franchise_idx on public.cable_routes(franchise);
create index if not exists cable_routes_cable_id_idx on public.cable_routes(cable_id);
create index if not exists cable_routes_source_idx on public.cable_routes(source_type, source_id);
create index if not exists cable_routes_target_idx on public.cable_routes(target_type, target_id);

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

drop trigger if exists tower_points_updated_at on public.tower_points;
create trigger tower_points_updated_at
before update on public.tower_points
for each row execute function public.update_updated_at_column();

drop trigger if exists cable_routes_updated_at on public.cable_routes;
create trigger cable_routes_updated_at
before update on public.cable_routes
for each row execute function public.update_updated_at_column();

alter table public.tower_points enable row level security;
alter table public.cable_routes enable row level security;

commit;
`;

async function tryConnect(host, port = 6543) {
  const connectionString = `postgresql://postgres.${projectRef}:${serviceRoleKey}@${host}:${port}/postgres`;
  const client = new Client({ connectionString, connectionTimeoutMillis: 10000 });
  
  try {
    await client.connect();
    console.log(`Connected to ${host}:${port}`);
    
    await client.query(migrationSQL);
    console.log('Migration executed successfully');
    
    const tables = await client.query(`
      SELECT table_name FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name IN ('tower_points', 'cable_routes')
    `);
    console.log('Tables:', tables.rows);
    
    await client.end();
    return true;
  } catch (err) {
    console.log(`Failed to connect to ${host}:${port} - ${err.message}`);
    await client.end().catch(() => {});
    return false;
  }
}

async function runMigration() {
  // Try pooler ports 6543 and 5432
  for (const host of hosts) {
    for (const port of [6543, 5432]) {
      const success = await tryConnect(host, port);
      if (success) return;
    }
  }
  console.log('All connection attempts failed');
}

runMigration();
