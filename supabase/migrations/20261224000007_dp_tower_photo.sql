begin;

-- DP aur Tower ki photo ka path (photo private storage bucket mein rehti hai)
alter table public.dps
  add column if not exists photo_path text;

alter table public.tower_points
  add column if not exists photo_path text;

-- Private bucket: aam link se photo nahi khulti, login wale ko signed link milta hai
insert into storage.buckets (id, name, public)
values ('dp-photos', 'dp-photos', false)
on conflict (id) do nothing;

commit;
