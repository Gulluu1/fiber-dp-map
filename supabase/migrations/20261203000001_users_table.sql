begin;

-- Users table for authentication
create table public.users (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('owner', 'engineer')),
  username text not null unique check (btrim(username) <> ''),
  phone_number text not null check (btrim(phone_number) <> ''),
  password_hash text not null check (btrim(password_hash) <> ''),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

-- Index for login lookups
create index users_username_idx on public.users(username);

-- Enable RLS
alter table public.users enable row level security;

-- Policy: users can only read their own record (for password reset verification)
create policy "Users can read own record" on public.users
  for select using (auth.uid() = id);

-- Seed users - PHONE NUMBERS NEED TO BE UPDATED BY USER
-- Owner: username=Balajitelecom, role=owner, phone=<GULSHAN_NUMBER>
-- Engineer: username=Balajitelecom, role=engineer, phone=<ENGINEER_NUMBER>
-- Passwords will be set via Supabase dashboard or seed script

-- Function to hash password (using crypt with bcrypt)
create extension if not exists pgcrypto;

-- Verify password function for login
-- crypt(password, stored_hash) returns the hash if password matches
create or replace function public.verify_password(input_password text, stored_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  return crypt(input_password, stored_hash) = stored_hash;
end;
$$;

-- Hash password function for registration/reset
create or replace function public.hash_password(password text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  return crypt(password, gen_salt('bf'));
end;
$$;

-- Update trigger for updated_at
create or replace function public.update_users_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger users_update_updated_at
before update on public.users
for each row execute function public.update_users_updated_at();

commit;