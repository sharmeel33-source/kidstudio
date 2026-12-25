-- KIDSTUDIO — the number of buttons on the whole shirt, typed by the owner.
-- Run in the Supabase SQL Editor. Safe to run more than once.
-- The existing grants and Row Level Security on public.designs already cover this column.
alter table public.designs
  add column if not exists button_count smallint
    check (button_count is null or button_count between 1 and 40);

notify pgrst, 'reload schema';
