-- Badlav record (activity_log) aur Pole/Joint point (map_points) ki table.
-- Supabase Dashboard > SQL Editor mein poora paste karke Run karo.
-- Idempotent hai: dobara chalane se kuch bigdega nahi, purana data nahi mitega.
-- Jab tak ye SQL nahi chalta, app bilkul waise hi chalegi jaisi ab hai —
-- sirf badlav record khaali dikhega aur Pole/Joint point nahi dalega.

begin;

-- Kisne (Owner/Engineer) kab kya joda, badla ya hataya.
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('owner', 'engineer')),
  action text not null check (action in ('joda', 'badla', 'hataya')),
  entity text not null,
  label text not null,
  created_at timestamp with time zone not null default now()
);

create index if not exists activity_log_created_at_idx
  on public.activity_log (created_at desc);

-- Line ke beech Pole ya Joint ka nishaan.
create table if not exists public.map_points (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pole', 'joint')),
  name text,
  note text,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- RLS on, koi policy nahi: aam (anon) chaabi se ye table koi nahi padh sakta.
-- Server apni service-role chaabi se kaam karta hai, use RLS nahi rokta.
alter table public.activity_log enable row level security;
alter table public.map_points enable row level security;

commit;
