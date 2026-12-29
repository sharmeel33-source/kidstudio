/**
 * A real Postgres (PGlite, in memory) with a small stand-in for the parts Supabase
 * provides: the roles, auth.users, auth.uid() and the storage tables. The app's own
 * SQL files are then run unchanged, so their rules are what gets tested.
 */
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

const STAND_IN = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text,
  raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz default now(), created_at timestamptz default now(),
  encrypted_password text default 'SECRET-HASH', confirmation_token text default 'SECRET-TOKEN');
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text,
  owner uuid, created_at timestamptz default now(), metadata jsonb, unique (bucket_id, name));
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;
`

/** Some projects grant these on every new table. The live one does not give the secret key's role that. */
const AUTOMATIC_GRANTS = `
-- what Supabase grants by default on new tables and functions in public
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`

/** The order the live project was built in. */
export const BEFORE_APPROVAL = [
  'schema.sql', 'phase6-size-charts.sql', 'stage1-buttons-pockets.sql', 'stage1-pocket-size.sql',
  'stage2-description.sql', 'stage3-button-count.sql', 'phase7-colourways.sql', 'section-11.sql',
  'launch-protection.sql', 'security-hardening-2026-12-24.sql', 'fix-grants.sql',
]

export const sql = (file: string) => readFileSync(new URL(`../supabase/${file}`, import.meta.url), 'utf8')

/** What was run live: everything except fix-grants.sql. */
export const AS_LIVE = BEFORE_APPROVAL.filter(f => f !== 'fix-grants.sql')

export async function createDatabase(files: string[] = BEFORE_APPROVAL, { automaticGrants = true } = {}) {
  const db = new PGlite()
  await db.exec(STAND_IN)
  if (automaticGrants) await db.exec(AUTOMATIC_GRANTS)
  for (const file of files) {
    try {
      await db.exec(sql(file))
    } catch (error) {
      throw new Error(`${file}: ${(error as Error).message}`)
    }
  }
  return db
}

export async function addUser(db: PGlite, email: string, confirmed = true): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    'insert into auth.users (email, email_confirmed_at) values ($1, $2) returning id', [email, confirmed ? new Date() : null])
  return rows[0].id
}

export type Role = 'anon' | 'authenticated' | 'service_role'

/** One statement run the way Supabase runs a request: as that role, for that user. */
export async function as<T = Record<string, unknown>>(db: PGlite, role: Role, userId: string | null, query: string, params: unknown[] = []) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ''])
  await db.exec(`set role ${role}`)
  try {
    return await db.query<T>(query, params)
  } finally {
    await db.exec('reset role')
  }
}
