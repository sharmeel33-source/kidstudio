-- READ-ONLY. Did security-hardening-2026-12-24.sql really run? Rows that say false
-- point to the numbered section of that file to run.
select '1 trigger functions cannot be called' as check_name,
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('handle_new_user', 'rls_auto_enable', 'protect_owner_flag')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) as ok
union all select '2 set_updated_at has a fixed search path',
  exists (select 1 from pg_proc where proname = 'set_updated_at' and pronamespace = 'public'::regnamespace
    and proconfig::text like '%search_path=%')
union all select '3 no own-data rule is open to the public role',
  not exists (select 1 from pg_policies where schemaname in ('public', 'storage') and roles = '{public}'
    and permissive = 'PERMISSIVE')
union all select '4 owner flag has its second lock',
  exists (select 1 from pg_trigger where tgname = 'profiles_protect_owner' and tgenabled <> 'D')
union all select '5 the app cannot write the AI tables or delete profiles',
  not (has_table_privilege('authenticated', 'public.ai_cache', 'insert, update, delete')
    or has_table_privilege('authenticated', 'public.ai_usage', 'insert, update, delete')
    or has_table_privilege('authenticated', 'public.profiles', 'delete, truncate'))
union all select '6 buckets have size and type limits',
  (select count(*) = 2 and bool_and(file_size_limit is not null and allowed_mime_types is not null and not public)
     from storage.buckets where id in ('fabrics', 'logos'));
