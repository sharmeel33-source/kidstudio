-- ── 11. ai_cache and ai_usage ───────────────────────────────────────────────
-- Only the ai-advisor Edge Function (service_role) writes these. A signed-in
-- user can read their own rows and nothing else, so the limit cannot be reset
-- from the app.
create table if not exists public.ai_cache (
  user_id    uuid references auth.users on delete cascade not null,
  kind       text not null,
  key        text not null,
  result     jsonb not null,
  model      text not null,
  created_at timestamptz default now() not null,
  primary key (user_id, kind, key)
);

create table if not exists public.ai_usage (
  user_id  uuid references auth.users on delete cascade not null,
  day      date not null,
  requests integer not null default 0,
  primary key (user_id, day)
);

grant select on public.ai_cache, public.ai_usage to authenticated;
grant select, insert, update, delete on public.ai_cache, public.ai_usage to service_role;

alter table public.ai_cache enable row level security;
alter table public.ai_usage enable row level security;

drop policy if exists "Users can read own AI answers" on public.ai_cache;
create policy "Users can read own AI answers"
  on public.ai_cache for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read own AI usage" on public.ai_usage;
create policy "Users can read own AI usage"
  on public.ai_usage for select to authenticated
  using (auth.uid() = user_id);

-- Counts one request if both limits allow it. Returns how many are left, or -1.
-- Days change at midnight US Pacific time, like Google's own free limit.
create or replace function public.ai_take_usage(p_user uuid, p_user_limit integer, p_total_limit integer)
returns integer language plpgsql set search_path = public as $$
declare
  today    date := (now() at time zone 'America/Los_Angeles')::date;
  mine     integer;
  everyone integer;
begin
  perform pg_advisory_xact_lock(hashtext('ai_usage'));
  select coalesce(sum(requests), 0),
         coalesce(sum(requests) filter (where user_id = p_user), 0)
    into everyone, mine
    from ai_usage where day = today;
  if mine >= p_user_limit or everyone >= p_total_limit then
    return -1;
  end if;
  insert into ai_usage (user_id, day, requests) values (p_user, today, 1)
    on conflict (user_id, day) do update set requests = ai_usage.requests + 1;
  return least(p_user_limit - mine - 1, p_total_limit - everyone - 1);
end;
$$;

-- Gives a request back when the AI did not answer.
create or replace function public.ai_refund_usage(p_user uuid)
returns void language sql set search_path = public as $$
  update ai_usage set requests = greatest(requests - 1, 0)
   where user_id = p_user and day = (now() at time zone 'America/Los_Angeles')::date;
$$;

revoke all on function public.ai_take_usage(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.ai_refund_usage(uuid) from public, anon, authenticated;
grant execute on function public.ai_take_usage(uuid, integer, integer) to service_role;
grant execute on function public.ai_refund_usage(uuid) to service_role;
