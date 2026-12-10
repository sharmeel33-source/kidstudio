-- KIDSTUDIO — Phase 6, step 6a: size charts.
-- Run in the Supabase SQL Editor (SQL Editor → New query → paste → Run).
-- Safe to run more than once. Charts start empty: nothing here holds a value.

-- ── 15a. size_charts: one row per named chart ("Regular fit", "Slim fit") ──
create table if not exists public.size_charts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users on delete cascade not null,
  garment_type text not null default 'boys-shirt',
  name         text not null check (char_length(name) between 1 and 80),
  created_at   timestamptz default now() not null,
  updated_at   timestamptz default now() not null
);

-- ── 15b. size_chart_versions: every version of a chart ─────────────────────
-- Values are stored in cm. A version's status applies to all its values:
-- only values in an approved version are final. Approved versions never change.
create table if not exists public.size_chart_versions (
  id           uuid primary key default gen_random_uuid(),
  chart_id     uuid references public.size_charts(id) on delete cascade not null,
  user_id      uuid references auth.users on delete cascade not null,
  version      integer not null check (version >= 1),
  status       text not null default 'draft'
                 check (status in ('draft', 'proposed', 'approved')),
  sizes        jsonb not null default '[]'::jsonb check (jsonb_typeof(sizes) = 'array'),
  points       jsonb not null default '[]'::jsonb check (jsonb_typeof(points) = 'array'),
  measurements jsonb not null default '{}'::jsonb check (jsonb_typeof(measurements) = 'object'),
  grading      jsonb not null default '{}'::jsonb check (jsonb_typeof(grading) = 'object'),
  -- warnings the user ticked as seen before approving
  acknowledged jsonb not null default '[]'::jsonb check (jsonb_typeof(acknowledged) = 'array'),
  note         text check (char_length(note) <= 500),
  proposed_at  timestamptz,
  approved_at  timestamptz,
  created_at   timestamptz default now() not null,
  updated_at   timestamptz default now() not null,
  unique (chart_id, version)
);

-- at most one draft per chart
create unique index if not exists size_chart_versions_one_draft
  on public.size_chart_versions (chart_id) where status = 'draft';

grant select, insert, update, delete on public.size_charts, public.size_chart_versions to authenticated;
alter table public.size_charts enable row level security;
alter table public.size_chart_versions enable row level security;

drop policy if exists "Users read own size charts" on public.size_charts;
create policy "Users read own size charts" on public.size_charts
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users add own size charts" on public.size_charts;
create policy "Users add own size charts" on public.size_charts
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users rename own size charts" on public.size_charts;
create policy "Users rename own size charts" on public.size_charts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- a chart with an approved version is part of the factory record: it stays
drop policy if exists "Users delete own unapproved size charts" on public.size_charts;
create policy "Users delete own unapproved size charts" on public.size_charts
  for delete to authenticated using (
    auth.uid() = user_id
    and not exists (
      select 1 from public.size_chart_versions v
      where v.chart_id = size_charts.id and v.status = 'approved'
    )
  );

drop policy if exists "Users read own chart versions" on public.size_chart_versions;
create policy "Users read own chart versions" on public.size_chart_versions
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "Users add draft chart versions" on public.size_chart_versions;
create policy "Users add draft chart versions" on public.size_chart_versions
  for insert to authenticated with check (
    auth.uid() = user_id
    and status = 'draft'
    and exists (select 1 from public.size_charts c where c.id = chart_id and c.user_id = auth.uid())
  );

drop policy if exists "Users change unapproved chart versions" on public.size_chart_versions;
create policy "Users change unapproved chart versions" on public.size_chart_versions
  for update to authenticated
  using (auth.uid() = user_id and status in ('draft', 'proposed'))
  with check (auth.uid() = user_id);

drop policy if exists "Users delete draft chart versions" on public.size_chart_versions;
create policy "Users delete draft chart versions" on public.size_chart_versions
  for delete to authenticated using (auth.uid() = user_id and status = 'draft');

-- Keeps the rules even if the app has a bug: approved versions never change,
-- proposed versions only change status, draft → approved must go via proposed.
create or replace function public.size_chart_version_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'approved' then
      raise exception 'An approved size chart version cannot be changed. Make a new version instead.';
    end if;
    if new.chart_id <> old.chart_id or new.user_id <> old.user_id or new.version <> old.version then
      raise exception 'A size chart version cannot be moved or renumbered.';
    end if;
    if old.status = 'proposed' and (
      new.sizes is distinct from old.sizes or new.points is distinct from old.points
      or new.measurements is distinct from old.measurements or new.grading is distinct from old.grading
    ) then
      raise exception 'A proposed size chart is locked. Move it back to draft to edit it.';
    end if;
    if old.status = 'draft' and new.status = 'approved' then
      raise exception 'Propose the size chart before approving it.';
    end if;
  end if;

  if new.status = 'draft' then
    new.proposed_at := null;
    new.approved_at := null;
  elsif new.status = 'proposed' and (tg_op = 'INSERT' or old.status <> 'proposed') then
    new.proposed_at := now();
  elsif new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    new.approved_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists size_chart_versions_guard on public.size_chart_versions;
create trigger size_chart_versions_guard
  before insert or update on public.size_chart_versions
  for each row execute procedure public.size_chart_version_guard();

drop trigger if exists size_charts_set_updated_at on public.size_charts;
create trigger size_charts_set_updated_at
  before update on public.size_charts
  for each row execute procedure public.set_updated_at();

-- ── 15c. designs: the approved chart version a design uses ─────────────────
-- Covered by the existing grants and Row Level Security on public.designs.
alter table public.designs
  add column if not exists size_chart_version_id uuid
    references public.size_chart_versions(id) on delete set null;

-- a design may only use one of its owner's APPROVED versions
create or replace function public.design_size_chart_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.size_chart_version_id is not null
     and (tg_op = 'INSERT' or new.size_chart_version_id is distinct from old.size_chart_version_id) then
    if not exists (
      select 1 from public.size_chart_versions v
      where v.id = new.size_chart_version_id and v.user_id = new.user_id and v.status = 'approved'
    ) then
      raise exception 'A design can only use one of your approved size charts.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists designs_size_chart_guard on public.designs;
create trigger designs_size_chart_guard
  before insert or update on public.designs
  for each row execute procedure public.design_size_chart_guard();

notify pgrst, 'reload schema';
