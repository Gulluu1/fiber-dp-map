begin;

alter table public.map_points
  add column if not exists core_no integer check (core_no is null or (core_no >= 1 and core_no <= 288)),
  add column if not exists core_colour text check (
    core_colour is null or core_colour in (
      'Blue', 'Orange', 'Green', 'Brown', 'Slate', 'White',
      'Red', 'Black', 'Yellow', 'Violet', 'Rose', 'Aqua'
    )
  );

commit;
