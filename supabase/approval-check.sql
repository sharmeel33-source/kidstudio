-- READ-ONLY. Run after approval.sql. Every row must say true.
select 'every app table has the approval rule' as check_name,
  not exists (
    select 1 from pg_tables t where t.schemaname = 'public' and t.tablename not in ('account_status', 'account_log')
    and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename
                    and p.policyname = 'approved_accounts_only' and p.permissive = 'RESTRICTIVE')) as ok
union all select 'every app table has row level security',
  not exists (select 1 from pg_tables where schemaname = 'public' and not rowsecurity)
union all select 'storage has both rules',
  (select count(*) = 2 from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and policyname in ('approved_accounts_only', 'upload_limits') and permissive = 'RESTRICTIVE')
union all select 'the app cannot write account status',
  not (has_table_privilege('authenticated', 'public.account_status', 'insert, update, delete')
    or has_table_privilege('anon', 'public.account_status', 'select, insert, update, delete'))
union all select 'the app cannot read or write the log',
  not (has_table_privilege('authenticated', 'public.account_log', 'select, insert, update, delete')
    or has_table_privilege('anon', 'public.account_log', 'select, insert, update, delete'))
union all select 'admin and limit functions are server-only',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('admin_list_accounts', 'admin_decide', 'admin_set_client', 'claim_request_email',
      'ai_take_usage_limited', 'ai_take_usage', 'ai_refund_usage', 'ai_usage_left', 'new_account_is_pending')
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
union all select 'new sign-ups will be pending',
  exists (select 1 from pg_trigger where tgname = 'on_auth_user_created_status' and tgenabled <> 'D');

-- and the numbers to compare with what you expect
select status, is_client, count(*) from public.account_status group by 1, 2 order by 1, 2;
