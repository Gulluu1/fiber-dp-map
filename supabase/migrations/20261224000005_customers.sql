-- Customer Point ke liye customers table.
-- Map par customer ke ghar ka point, kaun si DP se connection gaya hai.
-- Supabase Dashboard > SQL Editor mein poora paste karke Run karo.
-- Idempotent hai: dobara chalane se kuch bigdega nahi, purana data nahi mitega.
-- Jab tak ye SQL nahi chalta, app bilkul waise hi chalegi jaisi ab hai,
-- sirf customer wala hissa khaali dikhega.

begin;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  user_id text,
  mobile text,
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  dp_id uuid references public.dps(id) on delete set null,
  output_no integer check (output_no is null or output_no > 0),
  power_dbm numeric,
  plan_speed text,
  expiry_date date,
  note text,
  latitude double precision not null check (latitude >= -90 and latitude <= 90),
  longitude double precision not null check (longitude >= -180 and longitude <= 180),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists customers_dp_id_idx on public.customers (dp_id);
create index if not exists customers_user_id_idx on public.customers (user_id);

-- RLS on, koi policy nahi: aam (anon) chaabi se ye table koi nahi padh sakta.
-- Server apni service-role chaabi se kaam karta hai, use RLS nahi rokta.
alter table public.customers enable row level security;

commit;
