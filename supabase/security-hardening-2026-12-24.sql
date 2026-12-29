-- ═══════════════════════════════════════════════════════════════════════════
-- SECURITY HARDENING (written 24 Dec 2026). First run security-check.sql to see what is missing.
-- Run by hand in the Supabase SQL Editor, in one go. Safe to run again.
-- Nothing here deletes a table, a policy, a bucket or any data.
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Trigger-only functions must not be callable through the API ---------------
-- (handle_new_user fires from auth.users; rls_auto_enable is an event trigger.
--  A trigger does not need EXECUTE rights when it fires, only when it is created.)
revoke all on function public.handle_new_user()  from public, anon, authenticated;
do $$ begin -- this one exists only on some projects
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 2. set_updated_at gets a fixed search path ------------------------------------
-- (its body only uses now(), which lives in pg_catalog and is always found)
alter function public.set_updated_at() set search_path = '';

-- 3. Own-data policies: signed-in users only (was: the broad "public" role) -----
-- The rules themselves (auth.uid() = user_id ...) are unchanged.
alter policy "Users can manage own designs"            on public.designs             to authenticated;
alter policy "Users can manage own fabrics"            on public.fabrics             to authenticated;
alter policy "Users can manage own logos"              on public.logos               to authenticated;
alter policy "Users can manage own placement settings" on public.placement_settings  to authenticated;
alter policy "Users can manage own placement standards" on public.placement_standards to authenticated;
alter policy "Users can update own profile"            on public.profiles            to authenticated;
alter policy "Users can view own profile"              on public.profiles            to authenticated;

alter policy "Users upload own fabrics" on storage.objects to authenticated;
alter policy "Users read own fabrics"   on storage.objects to authenticated;
alter policy "Users delete own fabrics" on storage.objects to authenticated;
alter policy "Users upload own logos"   on storage.objects to authenticated;
alter policy "Users read own logos"     on storage.objects to authenticated;
alter policy "Users delete own logos"   on storage.objects to authenticated;

-- 4. Owner-flag second lock (the repo's SQL has it; the live database does not) --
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

revoke all on function public.protect_owner_flag() from public, anon, authenticated;

drop trigger if exists profiles_protect_owner on public.profiles;
create trigger profiles_protect_owner
  before insert or update on public.profiles
  for each row execute procedure public.protect_owner_flag();

-- 5. Grants that match the intent in supabase/fix-grants.sql ---------------------
-- AI tables: the app may only READ them; the Edge Function (service_role) writes.
revoke all on public.ai_cache, public.ai_usage from anon;
revoke insert, update, delete on public.ai_cache, public.ai_usage from authenticated;
-- profiles: the app never deletes a profile
revoke delete, truncate on public.profiles from authenticated;

-- 6. Storage: size and file-type limits ---------------------------------------
-- The app shrinks photos to about 300 KB; the biggest stored file today is 391 KB.
update storage.buckets set file_size_limit = 10485760 where id in ('fabrics', 'logos');   -- 10 MB
-- fabrics: the app always uploads these as JPEG (fabricStore.ts)
update storage.buckets set allowed_mime_types = array['image/jpeg'] where id = 'fabrics';
-- logos: JPEG, PNG and WebP (decision 24 Dec 2026; the app refuses other types, src/features/logos/logoFormat.ts).
-- The logo background remover always stores PNG. HEIC is NOT allowed: browsers other than Safari cannot open it.
update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'] where id = 'logos';

notify pgrst, 'reload schema';

-- ── CHECKS to run afterwards, one at a time (read-only) ──────────────────────────
-- select p.proname, has_function_privilege('anon', p.oid,'execute') anon_x,
--        has_function_privilege('authenticated', p.oid,'execute') auth_x
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('handle_new_user','rls_auto_enable','protect_owner_flag');
--   -> every row false / false
-- select tablename, policyname, roles from pg_policies
--  where roles = '{public}';                      -> no rows
-- select id, file_size_limit, allowed_mime_types from storage.buckets;
--   -> fabrics: 10485760, {image/jpeg}   logos: 10485760, {image/jpeg,image/png,image/webp}
-- select tgname from pg_trigger where tgname = 'profiles_protect_owner';   -> one row
--
-- ── ROLLBACKS (each on its own; none loses data) ─────────────────────────────────
-- step 1, if a new sign-up ever fails with "Database error saving new user":
--   grant execute on function public.handle_new_user() to public;
--   grant execute on function public.rls_auto_enable() to public;
-- step 2:  alter function public.set_updated_at() reset search_path;
-- step 3 (any policy):  alter policy "<name>" on <table> to public;
-- step 4:  drop trigger if exists profiles_protect_owner on public.profiles;
-- step 5:  grant insert, update, delete on public.ai_cache, public.ai_usage to authenticated;
--          grant delete on public.profiles to authenticated;
-- step 6:  update storage.buckets set file_size_limit = null, allowed_mime_types = null where id in ('fabrics','logos');
