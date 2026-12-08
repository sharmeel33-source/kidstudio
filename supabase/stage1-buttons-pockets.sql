-- KIDSTUDIO — Stage 1: buttons and pockets.
-- Run in the Supabase SQL Editor. Safe to run more than once.
-- (Same as section 12 of schema.sql.)
--
-- New columns on an existing table: the grants and Row Level Security on
-- public.designs already cover them. Saved designs get no pockets.
alter table public.designs
  add column if not exists button_colour text
    check (button_colour ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists button_finish text not null default 'matte'
    check (button_finish in ('matte', 'glossy', 'pearl', 'wood', 'metal')),
  add column if not exists button_thread_colour text
    check (button_thread_colour ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists pocket_count smallint not null default 0
    check (pocket_count in (0, 1, 2)),
  add column if not exists pocket_style text not null default 'plain'
    check (pocket_style in ('plain', 'flap')),
  add column if not exists flap_button boolean not null default false,
  add column if not exists topstitch_colour text
    check (topstitch_colour ~ '^#[0-9a-fA-F]{6}$');
