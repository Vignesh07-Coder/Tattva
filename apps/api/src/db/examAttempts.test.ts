import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Quiz tables and the subject importer, on an in-process Postgres with stand-in Supabase roles. */
const root = fileURLToPath(new URL('../../../..', import.meta.url));
const dir = `${root}/supabase/migrations`;
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const db = new PGlite();

const importSql = execFileSync(
  process.execPath,
  [`${root}/apps/api/scripts/quiz-import.mjs`, `${root}/supabase/quiz-content/java.json`, `${root}/supabase/quiz-content/iccl.json`],
  { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
);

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

const count = async (table: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0]!.n;

const insert = (score: number, attempt = '1') =>
  `insert into exam_attempts (user_id, attempt_id, quiz_id, score, total)
   values ('${A}', '10000000-0000-4000-8000-00000000000${attempt}', (select id from quizzes where slug = 'java-1'), ${score}, 20)`;

describe('quizzes migration and import', () => {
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
    await db.exec(readFileSync(`${dir}/20261205120000_quizzes.sql`, 'utf8'));
    await db.exec(importSql);
    await db.exec(importSql);
    await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);
  }, 60_000);
  afterAll(() => db.close());

  it('imports every question once, even when run twice', async () => {
    expect(await count('quizzes')).toBe(8);
    expect(await count('questions')).toBe(290);
    expect(await count('quiz_questions')).toBe(480);
  });

  it('hides questions and answers from the browser', async () => {
    for (const table of ['quizzes', 'questions', 'quiz_questions']) {
      expect((await as('authenticated', A, `select * from ${table}`)).error).toBeDefined();
      expect((await as('anon', '', `select * from ${table}`)).error).toBeDefined();
    }
  });

  it('lets only the server record attempts, once per attempt id', async () => {
    expect((await as('authenticated', A, insert(20))).error).toBeDefined();
    expect((await as('service_role', '', insert(13))).error).toBeUndefined();
    expect((await as('service_role', '', insert(13))).error).toBeDefined();
    expect((await as('service_role', '', insert(21, '2'))).error).toBeDefined();
  });

  it('shows a learner only their own attempts, read-only', async () => {
    expect((await as('authenticated', A, 'select score_pct from exam_attempts')).rows).toEqual([{ score_pct: '65.0' }]);
    expect((await as('authenticated', B, 'select * from exam_attempts')).rows).toEqual([]);
    expect((await as('authenticated', A, 'update exam_attempts set score = 20')).error).toBeDefined();
    expect((await as('authenticated', A, 'delete from exam_attempts')).error).toBeDefined();
  });

  it('keeps a quiz that has attempts from being deleted', async () => {
    expect((await as('service_role', '', "delete from quizzes where slug = 'java-1'")).error).toBeDefined();
  });
});
