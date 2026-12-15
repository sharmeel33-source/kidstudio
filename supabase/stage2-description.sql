-- KIDSTUDIO — Stage 2, Feature 5: product description writer.
-- Run in the Supabase SQL Editor (SQL Editor → New query → paste → Run).
-- Safe to run more than once. Run it BEFORE using the new app version:
-- saving a fabric needs the new pattern_description column.

-- ── 14a. profiles: brand name ──────────────────────────────────────────────
-- One row per user (made at sign-up). The brand appears in product
-- descriptions, and later in tech packs. null = leave the brand out.
alter table public.profiles
  add column if not exists brand_name text
    check (char_length(brand_name) <= 60);

-- profiles never had grants; the app may read, add and change only its own row
grant select on public.profiles to authenticated;
grant insert (id, full_name, business_name, brand_name) on public.profiles to authenticated;
grant update (id, full_name, business_name, brand_name) on public.profiles to authenticated;
-- (column-level on purpose: the owner flag added later must never be writable by the app)
alter table public.profiles enable row level security;

drop policy if exists "Users can add own profile" on public.profiles;
create policy "Users can add own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = id);

-- accounts made before the sign-up trigger existed get their row now
insert into public.profiles (id)
  select id from auth.users
  on conflict (id) do nothing;

-- ── 14b. fabrics: how the pattern looks ────────────────────────────────────
-- A few words from the AI ("small navy gingham check"), saved so each fabric
-- picture is looked at once. Cleared by the app when the picture changes.
-- Covered by the existing grants and Row Level Security on public.fabrics.
alter table public.fabrics
  add column if not exists pattern_description text
    check (char_length(pattern_description) <= 120);

-- ── 14c. designs: product description ──────────────────────────────────────
-- The description as the user edited it. Covered by the existing grants and
-- Row Level Security on public.designs.
alter table public.designs
  add column if not exists description text
    check (char_length(description) <= 2200),
  add column if not exists description_tone text
    check (description_tone in ('simple', 'premium'));

notify pgrst, 'reload schema';
