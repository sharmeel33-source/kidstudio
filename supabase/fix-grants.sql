-- ═══════════════════════════════════════════════════════════════════════════
-- FIX GRANTS. Run in the Supabase SQL Editor. Safe to run any number of times.
-- Puts back the correct permissions on EVERY app table, in one go:
--   * signed-in users (authenticated) may use their own rows (Row Level Security
--     still limits them to their own data)
--   * signed-out visitors (anon) get nothing
--   * profiles.is_owner can never be written from the app
-- Symptom this cures: "permission denied for table ..." in the app.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. ordinary tables: full use for signed-in users, nothing for anon -----------
revoke all on public.fabrics, public.logos, public.designs,
              public.size_charts, public.size_chart_versions,
              public.placement_standards, public.placement_settings
  from anon;
grant select, insert, update, delete on
  public.fabrics, public.logos, public.designs,
  public.size_charts, public.size_chart_versions,
  public.placement_standards, public.placement_settings
  to authenticated;
grant all on
  public.fabrics, public.logos, public.designs,
  public.size_charts, public.size_chart_versions,
  public.placement_standards, public.placement_settings
  to service_role;

-- 2. AI tables: users may only READ their own rows; only the Edge Function writes ---
revoke all on public.ai_cache, public.ai_usage from anon;
revoke insert, update, delete on public.ai_cache, public.ai_usage from authenticated;
grant select on public.ai_cache, public.ai_usage to authenticated;
grant all on public.ai_cache, public.ai_usage to service_role;

-- 3. profiles: COLUMN-level grants, so is_owner is never writable by the app ------
revoke all on public.profiles from anon;
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant insert (id, full_name, business_name, brand_name) on public.profiles to authenticated;
grant update (id, full_name, business_name, brand_name) on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- second lock on is_owner: even if a table-wide grant is ever run again by mistake,
-- a signed-in or signed-out user still cannot set or change the flag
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

-- 4. functions that only the Edge Function may call ------------------------------
revoke all on function public.ai_take_usage(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.ai_refund_usage(uuid) from public, anon, authenticated;
revoke all on function public.ai_usage_left(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_take_usage(uuid, integer, integer) to service_role;
grant execute on function public.ai_refund_usage(uuid) to service_role;
grant execute on function public.ai_usage_left(uuid, integer, integer) to service_role;

notify pgrst, 'reload schema';

-- 5. CHECK (run on its own afterwards). Every row should show what the comment says:
--   fabrics, logos, designs, size_charts, size_chart_versions, placement_standards,
--   placement_settings: authenticated = DELETE, INSERT, SELECT, UPDATE
--   ai_cache, ai_usage: authenticated = SELECT only
--   profiles: no table-level rows for authenticated (see the column check below)
-- select table_name, string_agg(privilege_type, ', ' order by privilege_type) as authenticated_can
--   from information_schema.role_table_grants
--  where grantee = 'authenticated' and table_schema = 'public'
--  group by table_name order by table_name;
-- is_owner must NOT appear here for authenticated:
-- select column_name, privilege_type from information_schema.column_privileges
--  where grantee = 'authenticated' and table_schema = 'public' and table_name = 'profiles'
--  order by column_name, privilege_type;
