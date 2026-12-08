-- KIDSTUDIO — pocket size and position, saved with each design.
-- PREVIEW SETTINGS ONLY — not a factory spec.
-- Run in the Supabase SQL Editor, after stage1-buttons-pockets.sql.
-- Safe to run more than once. The existing grants and Row Level Security on
-- public.designs already cover these columns.
alter table public.designs
  add column if not exists pocket_width_mm smallint not null default 112
    check (pocket_width_mm between 85 and 130),
  add column if not exists pocket_height_mm smallint not null default 125
    check (pocket_height_mm between 95 and 155),
  add column if not exists pocket_shift_mm smallint not null default 0
    check (pocket_shift_mm between -25 and 40);

notify pgrst, 'reload schema';
