begin;

create table public.cables (
  id uuid primary key default gen_random_uuid(),
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  name text not null check (btrim(name) <> ''),
  core_count integer not null check (core_count between 1 and 288),
  created_at timestamp with time zone not null default now(),
  unique (id, franchise)
);

create table public.cores (
  id uuid primary key default gen_random_uuid(),
  cable_id uuid not null references public.cables(id) on delete cascade,
  core_no integer not null check (core_no between 1 and 288),
  colour text not null check (colour in (
    'Blue', 'Orange', 'Green', 'Brown', 'Slate', 'White',
    'Red', 'Black', 'Yellow', 'Violet', 'Rose', 'Aqua'
  )),
  is_main_line boolean not null default false,
  created_at timestamp with time zone not null default now(),
  unique (cable_id, core_no)
);

create table public.dps (
  id uuid primary key default gen_random_uuid(),
  dp_number text not null unique check (btrim(dp_number) <> ''),
  franchise text not null check (franchise in ('GTPL', 'RADINET')),
  cable_id uuid not null,
  input_core_no integer not null,
  power_dbm double precision not null,
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  created_at timestamp with time zone not null default now(),
  constraint dps_cable_franchise_fk
    foreign key (cable_id, franchise)
    references public.cables(id, franchise)
    on delete cascade,
  constraint dps_input_core_fk
    foreign key (cable_id, input_core_no)
    references public.cores(cable_id, core_no)
);

create table public.dp_outputs (
  id uuid primary key default gen_random_uuid(),
  dp_id uuid not null references public.dps(id) on delete cascade,
  output_no integer not null check (output_no > 0),
  colour text not null check (btrim(colour) <> ''),
  power_dbm double precision not null,
  created_at timestamp with time zone not null default now(),
  unique (dp_id, output_no)
);

create index dps_cable_id_idx on public.dps(cable_id);

create or replace function public.tia598_colour(core_number integer)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select case ((core_number - 1) % 12) + 1
    when 1 then 'Blue'
    when 2 then 'Orange'
    when 3 then 'Green'
    when 4 then 'Brown'
    when 5 then 'Slate'
    when 6 then 'White'
    when 7 then 'Red'
    when 8 then 'Black'
    when 9 then 'Yellow'
    when 10 then 'Violet'
    when 11 then 'Rose'
    when 12 then 'Aqua'
  end;
$$;

create or replace function public.validate_core_number()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  cable_core_count integer;
begin
  select core_count
    into cable_core_count
    from public.cables
    where id = new.cable_id;

  if new.core_no > cable_core_count then
    raise exception 'Core number % exceeds cable core count %', new.core_no, cable_core_count;
  end if;

  return new;
end;
$$;

create trigger cores_validate_core_number
before insert or update of cable_id, core_no on public.cores
for each row execute function public.validate_core_number();

create or replace function public.generate_cable_cores()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.cores (cable_id, core_no, colour)
  select new.id, core_number, public.tia598_colour(core_number)
  from generate_series(1, new.core_count) as core_number;

  return new;
end;
$$;

create trigger cables_generate_cores
after insert on public.cables
for each row execute function public.generate_cable_cores();

create or replace function public.sync_cable_core_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.core_count = old.core_count then
    return new;
  end if;

  delete from public.cores
  where cable_id = new.id and core_no > new.core_count;

  insert into public.cores (cable_id, core_no, colour)
  select new.id, core_number, public.tia598_colour(core_number)
  from generate_series(old.core_count + 1, new.core_count) as core_number
  on conflict (cable_id, core_no) do nothing;

  return new;
end;
$$;

create trigger cables_sync_core_count
after update of core_count on public.cables
for each row execute function public.sync_cable_core_count();

-- Keep the public API locked down until authentication/access policies are added.
alter table public.cables enable row level security;
alter table public.cores enable row level security;
alter table public.dps enable row level security;
alter table public.dp_outputs enable row level security;

do $$
declare
  radinet_cable_id uuid;
  gtpl_cable_id uuid;
begin
  insert into public.cables (franchise, name, core_count)
  values ('RADINET', 'RADINET 12-core cable', 12)
  returning id into radinet_cable_id;

  update public.cores
  set is_main_line = true
  where cable_id = radinet_cable_id and core_no in (1, 2);

  insert into public.cables (franchise, name, core_count)
  values ('GTPL', 'GTPL 6-core cable', 6)
  returning id into gtpl_cable_id;

  -- Requested GTPL exception: core 1 is white; the remaining cores follow TIA-598.
  update public.cores
  set
    colour = case when core_no = 1 then 'White' else public.tia598_colour(core_no - 1) end,
    is_main_line = core_no = 1
  where cable_id = gtpl_cable_id;
end;
$$;

commit;
