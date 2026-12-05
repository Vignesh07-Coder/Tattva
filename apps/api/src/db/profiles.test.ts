import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Access rules for `profiles` and trap counting, on an in-process Postgres. */
const dir = fileURLToPath(new URL('../../../../supabase/migrations', import.meta.url));
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const db = new PGlite();

async function as(role: string, user: string, sql: string) {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}; set local request.jwt.claim.sub = '${user}';`);
    const r = await db.query(sql);
    await db.exec('commit');
    return { rows: r.rows, error: undefined };
  } catch (e) {
    await db.exec('rollback');
    return { rows: [], error: String(e) };
  }
}

describe('profiles migration', () => {
  beforeAll(async () => {
    await db.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
      create function auth.role() returns text language sql stable as $f$ select current_user::text $f$;
      grant usage on schema public, auth to anon, authenticated, service_role;
      grant execute on all functions in schema auth to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    `);
    const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) await db.exec(readFileSync(`${dir}/${file}`, 'utf8'));
    await db.exec(readFileSync(`${dir}/20261205130000_profiles.sql`, 'utf8'));
    await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  }, 60_000);
  afterAll(() => db.close());

  it('lets only the server write, and a learner read only their own row', async () => {
    const insert = `insert into profiles (user_id, display_name) values ('${A}', 'Asha')`;
    expect((await as('authenticated', A, insert)).error).toBeDefined();
    expect((await as('service_role', '', insert)).error).toBeUndefined();
    expect((await as('authenticated', A, 'select display_name from profiles')).rows).toEqual([{ display_name: 'Asha' }]);
    expect((await as('authenticated', B, 'select * from profiles')).rows).toEqual([]);
    expect((await as('anon', '', 'select * from profiles')).error).toBeDefined();
  });

  it('rejects values the form does not offer', async () => {
    expect((await as('service_role', '', "update profiles set semester = 9")).error).toBeDefined();
    expect((await as('service_role', '', "update profiles set branch = 'XYZ'")).error).toBeDefined();
  });

  it('keeps trap counting away from the browser', async () => {
    const call = `select record_trap_attempt('${A}')`;
    expect((await as('authenticated', A, call)).error).toBeDefined();
    expect((await as('service_role', '', call)).error).toBeUndefined();
  });
});
