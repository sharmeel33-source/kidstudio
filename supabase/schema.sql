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
