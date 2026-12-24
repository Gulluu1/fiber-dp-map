-- Login suraksha (rate limiting) ke liye ginti wali table.
-- Baar-baar galat password / galat phone number try ho to kuch der rok lagti hai.
-- Supabase Dashboard > SQL Editor mein poora paste karke Run karo.
-- Idempotent hai: dobara chalane se kuch bigdega nahi, purana data nahi mitega.
-- Jab tak ye SQL nahi chalta, login bilkul waise hi chalega jaisa ab hai,
-- sirf ye nayi rok band rahegi.

begin;

create table if not exists public.auth_rate_limits (
  key text primary key,
  fail_count integer not null default 0,
  locked_until timestamp with time zone,
  updated_at timestamp with time zone not null default now()
);

-- RLS on, koi policy nahi: aam (anon) chaabi se ye table koi nahi padh sakta.
-- Server apni service-role chaabi se kaam karta hai, use RLS nahi rokta.
alter table public.auth_rate_limits enable row level security;

commit;
