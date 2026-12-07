-- ============================================================
-- KIDSTUDIO AI — Database Schema
-- Run this in Supabase: SQL Editor → New query → paste → Run
-- ============================================================


-- ── 1. profiles ────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  full_name     text,
  business_name text,
  created_at    timestamptz default now() not null
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- Auto-create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- ── 2. fabrics ─────────────────────────────────────────────────────────────
create table if not exists public.fabrics (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users on delete cascade not null,
  name             text not null,
  storage_path     text not null,
  repeat_width_cm  numeric(6,2),
  repeat_height_cm numeric(6,2),
  created_at       timestamptz default now() not null,
  updated_at       timestamptz default now() not null
);

alter table public.fabrics enable row level security;

create policy "Users can manage own fabrics"
  on public.fabrics for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ── 3. logos ───────────────────────────────────────────────────────────────
create table if not exists public.logos (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid references auth.users on delete cascade not null,
  name           text not null,
  original_path  text not null,
  processed_path text,
  created_at     timestamptz default now() not null
);

alter table public.logos enable row level security;

create policy "Users can manage own logos"
  on public.logos for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ── 4. Storage buckets ─────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
  values ('fabrics', 'fabrics', false)
  on conflict do nothing;

insert into storage.buckets (id, name, public)
  values ('logos', 'logos', false)
  on conflict do nothing;


-- ── 5. Storage RLS policies — fabrics bucket ───────────────────────────────
-- Files are stored as {user_id}/{filename}
-- (storage.foldername(name))[1] returns the first path segment = user_id

create policy "Users upload own fabrics"
  on storage.objects for insert
  with check (
    bucket_id = 'fabrics'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users read own fabrics"
  on storage.objects for select
  using (
    bucket_id = 'fabrics'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users delete own fabrics"
  on storage.objects for delete
  using (
    bucket_id = 'fabrics'
    and auth.uid()::text = (storage.foldername(name))[1]
  );


-- ── 6. Storage RLS policies — logos bucket ─────────────────────────────────
-- Originals:  {user_id}/{filename}
-- Processed:  {user_id}/processed/{filename}
-- Both are covered because (storage.foldername(name))[1] = user_id in both cases

create policy "Users upload own logos"
  on storage.objects for insert
  with check (
    bucket_id = 'logos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users read own logos"
  on storage.objects for select
  using (
    bucket_id = 'logos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users delete own logos"
  on storage.objects for delete
  using (
    bucket_id = 'logos'
    and auth.uid()::text = (storage.foldername(name))[1]
  );


-- ══════════════════════════════════════════════════════════════════════════════
-- PHASE 3 — Run only the section below if Phases 1-2 are already applied.
-- ══════════════════════════════════════════════════════════════════════════════


-- ── 7. designs ─────────────────────────────────────────────────────────────
-- Stores a user's saved shirt designs.
-- fabric_id links to the chosen fabric (nullable so the row can be created
-- before a fabric is chosen).  Phase 4 will add logo placement columns.

create table if not exists public.designs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users on delete cascade not null,
  name            text not null default 'Untitled design',
  garment_type    text not null default 'boys-shirt',
  fabric_id       uuid references public.fabrics(id) on delete set null,
  status          text not null default 'draft'
                    check (status in ('draft', 'approved')),
  created_at      timestamptz default now() not null,
  updated_at      timestamptz default now() not null
);

-- Keep updated_at current automatically
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists designs_set_updated_at on public.designs;
create trigger designs_set_updated_at
  before update on public.designs
  for each row execute procedure public.set_updated_at();

-- Grant to the authenticated role so PostgREST can execute queries
grant select, insert, update, delete
  on public.designs to authenticated;

-- Row Level Security
alter table public.designs enable row level security;

create policy "Users can manage own designs"
  on public.designs for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);


-- ══════════════════════════════════════════════════════════════════════════════
-- FABRIC PROCESSING — Run only the section below if the sections above are
-- already applied. Safe to run more than once.
-- ══════════════════════════════════════════════════════════════════════════════


-- ── 8. fabrics: pattern, real size, re-editing and supplier details ─────────
alter table public.fabrics
  add column if not exists original_path  text,
  add column if not exists edit_settings  jsonb,
  add column if not exists is_plain       boolean not null default false,
  add column if not exists repeats_x      integer,
  add column if not exists repeats_y      integer,
  add column if not exists crop_width_cm  numeric(7,2),
  add column if not exists crop_height_cm numeric(7,2),
  add column if not exists label_path     text,
  add column if not exists sort_ref_no    text,
  add column if not exists fabric_width   text,
  add column if not exists gsm            text,
  add column if not exists yarn_count     text,
  add column if not exists composition    text,
  add column if not exists supplier       text;

grant select, insert, update, delete
  on public.fabrics to authenticated;

alter table public.fabrics enable row level security;

-- Original and label photos live in the private "fabrics" bucket under
-- {user_id}/..., so the storage policies in section 5 already protect them.
