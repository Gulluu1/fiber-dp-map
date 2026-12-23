-- Authenticator app (TOTP) login ke liye users table mein naye column.
-- Supabase Dashboard > SQL Editor mein poora paste karke Run karo.
-- Idempotent hai: dobara chalane se kuch bigdega nahi, purana data nahi mitega.
-- Jab tak ye SQL nahi chalta, login purane password + captcha se chalta rahega.

begin;

alter table public.users
  add column if not exists totp_secret text;

alter table public.users
  add column if not exists totp_pending_secret text;

alter table public.users
  add column if not exists totp_enabled boolean not null default false;

alter table public.users
  add column if not exists totp_backup_code_hashes text[];

alter table public.users
  add column if not exists totp_last_counter bigint;

alter table public.users
  add column if not exists totp_failed_attempts integer not null default 0;

alter table public.users
  add column if not exists totp_locked_until timestamp with time zone;

commit;
