-- ═══════════════════════════════════════════════════════════════════════════
-- LAUNCH PROTECTION. Run once in the Supabase SQL Editor. Safe to run again.
-- 1. an owner flag on profiles that the app itself can never change
-- 2. a function that tells the Edge Function how many AI requests are left
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. owner flag --------------------------------------------------------------
alter table public.profiles
  add column if not exists is_owner boolean not null default false;

-- The app may only read and change the ordinary columns. is_owner can be
-- changed only here in the SQL Editor, never from the app. (id is included because the app saves with an upsert; RLS still pins it to your own row.)
revoke insert, update on public.profiles from authenticated;
grant insert (id, full_name, business_name, brand_name) on public.profiles to authenticated;
grant update (id, full_name, business_name, brand_name) on public.profiles to authenticated;
grant select on public.profiles to authenticated;
grant select on public.profiles to service_role;

-- Second lock: even if a table-wide grant is ever run again by mistake, the app
-- still cannot set or change the flag.
create or replace function public.protect_owner_flag()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.is_owner then
      raise exception 'The owner flag cannot be set from the app.';
    end if;
    if tg_op = 'UPDATE' and new.is_owner is distinct from old.is_owner then
      raise exception 'The owner flag cannot be changed from the app.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_owner on public.profiles;
create trigger profiles_protect_owner
  before insert or update on public.profiles
  for each row execute procedure public.protect_owner_flag();

-- 2. requests left today -----------------------------------------------------
create or replace function public.ai_usage_left(p_user uuid, p_user_limit integer, p_total_limit integer)
returns integer language plpgsql set search_path = public as $$
declare
  today    date := (now() at time zone 'America/Los_Angeles')::date;
  mine     integer;
  everyone integer;
begin
  select coalesce(sum(requests), 0),
         coalesce(sum(requests) filter (where user_id = p_user), 0)
    into everyone, mine
    from ai_usage where day = today;
  return greatest(0, least(p_user_limit - mine, p_total_limit - everyone));
end;
$$;

revoke all on function public.ai_usage_left(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_usage_left(uuid, integer, integer) to service_role;

-- 3. make yourself the owner (edit the email, then run this line on its own) --
-- update public.profiles set is_owner = true
--   where id = (select id from auth.users where email = 'YOUR-EMAIL-HERE');
