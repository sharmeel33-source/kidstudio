-- ═══════════════════════════════════════════════════════════════════════════
-- ACCOUNT APPROVAL AND DAILY LIMITS. Back up first (scripts/backup-supabase.mjs).
-- Paste the whole file into the Supabase SQL Editor and run it once. Safe to run
-- again: a second run never approves anyone. Deletes no rows and no files.
--   * every account that exists on the first run stays approved
--   * every account made afterwards starts as 'pending'
--   * pending and declined accounts cannot read or write any app table or file
-- Undo: supabase/approval-rollback.sql
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- 1. status of each account. The app can read its own row and can never write. --
create table if not exists public.account_status (
  user_id      uuid primary key references auth.users on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  is_client    boolean not null default false, -- gets the reserved AI allowance and higher upload limits
  requested_at timestamptz not null default now(),
  notified_at  timestamptz,                    -- when the admin was emailed about this request
  decided_at   timestamptz,
  decided_by   uuid
);

-- who decided what, and when (no link to auth.users, so it outlives a deleted account)
create table if not exists public.account_log (
  id          bigint generated always as identity primary key,
  user_id     uuid not null,
  user_email  text,
  action      text not null check (action in ('approved', 'declined', 'removed', 'existing', 'client_on', 'client_off')),
  admin_id    uuid,
  admin_email text,
  at          timestamptz not null default now()
);

revoke all on public.account_status, public.account_log from public, anon, authenticated;
grant select on public.account_status to authenticated;
grant select, insert, update on public.account_status to service_role;
grant select, insert on public.account_log to service_role;
alter table public.account_status enable row level security;
alter table public.account_log enable row level security;
drop policy if exists "Users read own status" on public.account_status;
create policy "Users read own status" on public.account_status
  for select to authenticated using (auth.uid() = user_id);

-- 2. new accounts start as pending ----------------------------------------------
create or replace function public.new_account_is_pending()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.account_status (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.new_account_is_pending() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_status on auth.users;
create trigger on_auth_user_created_status
  after insert on auth.users for each row execute procedure public.new_account_is_pending();

-- 3. existing accounts stay approved (only while the table is still empty) -------
with existing as (
  insert into public.account_status (user_id, status, decided_at)
  select u.id, 'approved', now() from auth.users u
  where not exists (select 1 from public.account_status)
  returning user_id
)
insert into public.account_log (user_id, user_email, action)
select e.user_id, u.email, 'existing' from existing e join auth.users u on u.id = e.user_id;

-- 4. the rule itself ------------------------------------------------------------
create or replace function public.is_approved()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.account_status where user_id = auth.uid() and status = 'approved')
$$;
revoke all on function public.is_approved() from public;
grant execute on function public.is_approved() to anon, authenticated, service_role;

-- "restrictive" rules are added ON TOP of the existing own-data rules: both must pass
do $$
declare t text;
begin
  foreach t in array array['profiles', 'fabrics', 'logos', 'designs', 'placement_standards',
    'placement_settings', 'size_charts', 'size_chart_versions', 'ai_cache', 'ai_usage']
  loop
    execute format('drop policy if exists approved_accounts_only on public.%I', t);
    execute format('create policy approved_accounts_only on public.%I as restrictive for all '
      'using (public.is_approved()) with check (public.is_approved())', t);
  end loop;
end $$;

drop policy if exists approved_accounts_only on storage.objects;
create policy approved_accounts_only on storage.objects as restrictive for all
  using (bucket_id not in ('fabrics', 'logos') or public.is_approved())
  with check (bucket_id not in ('fabrics', 'logos') or public.is_approved());

-- 5. upload limits per account ---------------------------------------------------
-- others: 30 files in 24 hours and 200 files in all. Client: 200 a day, 5000 in all.
create or replace function public.upload_allowed()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  client boolean;
  today  bigint;
  total  bigint;
begin
  select coalesce(bool_or(is_client), false) into client from public.account_status where user_id = auth.uid();
  select count(*) filter (where o.created_at > now() - interval '24 hours'), count(*)
    into today, total
    from storage.objects o
   where o.bucket_id in ('fabrics', 'logos') and (storage.foldername(o.name))[1] = auth.uid()::text;
  return today < case when client then 200 else 30 end and total < case when client then 5000 else 200 end;
end;
$$;
revoke all on function public.upload_allowed() from public;
grant execute on function public.upload_allowed() to anon, authenticated, service_role;

drop policy if exists upload_limits on storage.objects;
create policy upload_limits on storage.objects as restrictive for insert
  with check (bucket_id not in ('fabrics', 'logos') or public.upload_allowed());

-- 6. admin actions (only the server can call these) ------------------------------
create or replace function public.admin_list_accounts()
returns table (user_id uuid, email text, status text, is_client boolean, requested_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, coalesce(s.status, 'pending'), coalesce(s.is_client, false),
         coalesce(s.requested_at, u.created_at), s.decided_at
    from auth.users u left join public.account_status s on s.user_id = u.id
   where u.email_confirmed_at is not null      -- asked for a code but never typed it in: not a request
   order by 5 desc
$$;

-- returns the person's email when something changed, null when it already was so
create or replace function public.admin_decide(p_user uuid, p_decision text, p_admin uuid, p_admin_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  who    text;
  before text;
  after  text;
begin
  if p_decision not in ('approve', 'decline', 'remove') then raise exception 'Unknown decision'; end if;
  if p_user = p_admin then raise exception 'You cannot change your own account'; end if;
  select email into who from auth.users where id = p_user and email_confirmed_at is not null;
  if not found then raise exception 'No such account'; end if;
  insert into public.account_status (user_id) values (p_user) on conflict (user_id) do nothing;
  select status into before from public.account_status where user_id = p_user for update;
  after := case when p_decision = 'approve' then 'approved' else 'declined' end;
  if before = after then return null; end if;
  if p_decision = 'remove' and before <> 'approved' then raise exception 'This account has no access to remove'; end if;
  if p_decision = 'decline' and before = 'approved' then raise exception 'Use Remove access for an approved account'; end if;
  update public.account_status set status = after, decided_at = now(), decided_by = p_admin where user_id = p_user;
  insert into public.account_log (user_id, user_email, action, admin_id, admin_email)
  values (p_user, who, case p_decision when 'approve' then 'approved' when 'decline' then 'declined' else 'removed' end,
          p_admin, p_admin_email);
  return who;
end;
$$;

-- mark or unmark an approved account as the client
create or replace function public.admin_set_client(p_user uuid, p_client boolean, p_admin uuid, p_admin_email text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  who text;
begin
  select email into who from auth.users where id = p_user;
  update public.account_status set is_client = p_client
   where user_id = p_user and status = 'approved' and is_client is distinct from p_client;
  if not found then
    if exists (select 1 from public.account_status where user_id = p_user and status = 'approved') then return false; end if;
    raise exception 'Only an approved account can be the client';
  end if;
  insert into public.account_log (user_id, user_email, action, admin_id, admin_email)
  values (p_user, who, case when p_client then 'client_on' else 'client_off' end, p_admin, p_admin_email);
  return true;
end;
$$;

-- "email the admin about this request" is claimed once; at most 20 such emails a day
create or replace function public.claim_request_email(p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.account_status where notified_at > now() - interval '24 hours') >= 20 then
    return false;
  end if;
  update public.account_status set notified_at = now()
   where user_id = p_user and status = 'pending' and notified_at is null;
  return found;
end;
$$;

revoke all on function public.admin_list_accounts(), public.admin_decide(uuid, text, uuid, text),
  public.admin_set_client(uuid, boolean, uuid, text), public.claim_request_email(uuid) from public, anon, authenticated;
grant execute on function public.admin_list_accounts(), public.admin_decide(uuid, text, uuid, text),
  public.admin_set_client(uuid, boolean, uuid, text), public.claim_request_email(uuid) to service_role;

-- 7. AI limits: a daily limit for everyone, with part of the total kept for the client
-- "attempts" is never given back, so requests that fail cannot be repeated for ever.
alter table public.ai_usage add column if not exists attempts integer not null default 0;

create or replace function public.ai_take_usage_limited(
  p_user uuid, p_user_limit integer, p_client_limit integer, p_total_limit integer, p_client_reserve integer, p_take boolean)
returns integer language plpgsql security definer set search_path = public as $$
declare
  today    date := (now() at time zone 'America/Los_Angeles')::date;
  account  public.account_status%rowtype;
  mine     integer;
  tries    integer;
  everyone integer;
  others   integer;
  my_limit integer;
  pool     integer;
begin
  select * into account from account_status where user_id = p_user;
  if not found or account.status <> 'approved' then return -2; end if;
  perform pg_advisory_xact_lock(hashtext('ai_usage'));
  select coalesce(sum(u.requests), 0),
         coalesce(sum(u.requests) filter (where u.user_id = p_user), 0),
         coalesce(sum(u.attempts) filter (where u.user_id = p_user), 0),
         coalesce(sum(u.requests) filter (where not coalesce(s.is_client, false)), 0)
    into everyone, mine, tries, others
    from ai_usage u left join account_status s on s.user_id = u.user_id
   where u.day = today;
  my_limit := case when account.is_client then p_client_limit else p_user_limit end;
  pool := p_total_limit - everyone;
  -- part of the total is held back only once there IS an approved client
  if not account.is_client and exists (select 1 from account_status c where c.is_client and c.status = 'approved') then
    pool := least(pool, p_total_limit - p_client_reserve - others);
  end if;
  if not p_take then return greatest(0, least(my_limit - mine, pool)); end if;
  if mine >= my_limit or pool <= 0 or tries >= my_limit * 3 then return -1; end if;
  insert into ai_usage (user_id, day, requests, attempts) values (p_user, today, 1, 1)
    on conflict (user_id, day) do update set requests = ai_usage.requests + 1, attempts = ai_usage.attempts + 1;
  return least(my_limit - mine - 1, pool - 1);
end;
$$;
revoke all on function public.ai_take_usage_limited(uuid, integer, integer, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.ai_take_usage_limited(uuid, integer, integer, integer, integer, boolean) to service_role;

notify pgrst, 'reload schema';
commit;
