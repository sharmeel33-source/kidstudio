-- Emergency undo of approval.sql. Removes the approval rules, so pending and declined
-- accounts get in again. Turn off new sign-ups first. Keeps all tables and rows.
begin;
do $$
declare t text;
begin
  foreach t in array array['profiles', 'fabrics', 'logos', 'designs', 'placement_standards',
    'placement_settings', 'size_charts', 'size_chart_versions', 'ai_cache', 'ai_usage']
  loop execute format('drop policy if exists approved_accounts_only on public.%I', t); end loop;
end $$;
drop policy if exists approved_accounts_only on storage.objects;
drop policy if exists upload_limits on storage.objects;
notify pgrst, 'reload schema';
commit;
