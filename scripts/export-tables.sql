-- READ-ONLY. One SELECT for the Supabase SQL Editor: it changes nothing.
-- Returns one row per table in "public", plus
--   _accounts  who has an account (no passwords, no tokens)
--   _files     every file in the two buckets, so the backup can be checked
-- Run it, then Export > Download CSV into the backup folder.
-- The rows are JSON, base64 wrapped so nothing is mangled on the way;
-- scripts/check-backup.mjs unpacks them into readable files.
with wanted(name, query) as (
  select tablename::text, format('select * from public.%I', tablename) from pg_tables where schemaname = 'public'
  union all select '_accounts', 'select id, email, created_at, email_confirmed_at from auth.users'
  union all select '_files', 'select bucket_id, name, (metadata->>''size'')::bigint as size from storage.objects where bucket_id in (''fabrics'', ''logos'')'
)
select w.name as table_name,
       substring(x.body from '<n>([0-9]+)</n>')::bigint as row_count,
       -- base64 has no characters XML would change, so it is cut out as plain text
       (select string_agg(m.part[1], '' order by m.nr)
          from regexp_matches(x.body, '<part>([^<]*)</part>', 'g') with ordinality as m(part, nr)) as rows_base64
from wanted w
cross join lateral (select query_to_xml(format(
  'with d as (select count(*) as n,
                     translate(encode(convert_to(coalesce(jsonb_agg(to_jsonb(r)), ''[]'')::text, ''UTF8''), ''base64''), E''\n'', '''') as j
              from (%s) r)
   select n, substr(j, start, 1000000) as part from d, generate_series(1, length(j), 1000000) as start',
  w.query), false, true, '')::text as body) as x
order by 1;
