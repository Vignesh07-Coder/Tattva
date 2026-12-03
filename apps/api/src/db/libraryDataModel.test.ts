import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Applies every migration to an in-process Postgres (PGlite) and tries to break
 * the access rules. Supabase's roles, `auth` schema and default grants are
 * stand-ins, so this does not replace checking a real project after migrating.
 * The checks share one database and run in order.
 */
const dir = fileURLToPath(new URL('../../../../supabase/migrations', import.meta.url));
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const db = new PGlite();

async function setUp(): Promise<void> {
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

  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    // An enrollment made before the library migration, as in production.
    if (file === '20261203120000_library_data_model.sql') {
      await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}');
        insert into public.course_enrollments (user_id, course_key) values ('${A}', 'maths-for-ml');`);
    }
    await db.exec(readFileSync(`${dir}/${file}`, 'utf8'));
  }
  // The new migration must be safe to run twice.
  await db.exec(readFileSync(`${dir}/20261203120000_library_data_model.sql`, 'utf8'));
}

interface Outcome {
  rows: Record<string, unknown>[];
  affected: number;
  error?: string;
}

async function as(role: string, user: string, sql: string): Promise<Outcome> {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}; set local request.jwt.claim.sub = '${user}';`);
    const r = await db.query<Record<string, unknown>>(sql);
    await db.exec('commit');
    return { rows: r.rows, affected: r.affectedRows ?? 0 };
  } catch (e) {
    await db.exec('rollback');
    return { rows: [], affected: 0, error: e instanceof Error ? e.message : String(e) };
  }
}
const svc = (sql: string) => as('service_role', '', sql);
const ua = (sql: string) => as('authenticated', A, sql);
const ub = (sql: string) => as('authenticated', B, sql);

const refused = (name: string, run: () => Promise<Outcome>) =>
  it(name, async () => {
    expect((await run()).error).toBeDefined();
  });
const noEffect = (name: string, run: () => Promise<Outcome>) =>
  it(name, async () => {
    const r = await run();
    if (!r.error) expect([r.affected, r.rows.length]).toEqual([0, 0]);
  });
const works = (name: string, run: () => Promise<Outcome>) =>
  it(name, async () => {
    expect((await run()).error).toBeUndefined();
  });

const id = (n: string) => `10000000-0000-4000-8000-0000000000${n}`;
const sum = 'a'.repeat(64);

describe('library data model migration', () => {
  beforeAll(setUp, 60_000);
  afterAll(() => db.close());

  refused('source without a licence is rejected', () =>
    svc(
      `insert into source_works (title, authors, origin_url, licence, licence_url) values ('t','a','u','','l')`,
    ),
  );
  works('service role adds a work', () =>
    svc(
      `insert into source_works (id, title, authors, origin_url, licence, licence_url) values ('${id('01')}','Book','Author','u','CC BY-SA','l')`,
    ),
  );
  refused("extraction method 'ai' is rejected", () =>
    svc(
      `insert into source_versions (work_id, version_label, checksum_sha256, extraction_method) values ('${id('01')}','x','${sum}','ai')`,
    ),
  );
  works('service role adds two versions', () =>
    svc(
      `insert into source_versions (id, work_id, version_label, checksum_sha256, extraction_method) values
   ('${id('02')}','${id('01')}','v1','${sum}','manual'), ('${id('03')}','${id('01')}','draft','${sum}','manual')`,
    ),
  );
  works('service role adds blocks', () =>
    svc(
      `insert into source_blocks (id, version_id, stable_key, kind, section_ref, position, content, review_status) values
   ('${id('11')}','${id('02')}','ok','definition','1',1,'approved text','approved'),
   ('${id('12')}','${id('02')}','wait','theorem','1',2,'unreviewed text','pending'),
   ('${id('13')}','${id('03')}','draft','prose','1',1,'draft text','approved')`,
    ),
  );
  noEffect('nothing is visible before publishing', () => ua(`select * from source_blocks`));
  works('service role publishes v1', () =>
    svc(`update source_versions set published_at = now() where id = '${id('02')}'`),
  );

  it('learner sees only the approved, published block', async () => {
    const seen = await ua(`select stable_key from source_blocks`);
    expect(seen.rows.map((r) => r.stable_key)).toEqual(['ok']);
  });
  refused('anonymous cannot read the library', () => as('anon', '', `select * from source_blocks`));
  refused('learner cannot add a topic', () =>
    ua(`insert into topics (slug, subject, title) values ('x','s','t')`),
  );
  refused('learner cannot edit a block', () => ua(`update source_blocks set content = 'hacked'`));
  refused('learner cannot delete a course', () => ua(`delete from courses`));

  refused('published block cannot be edited', () =>
    svc(`update source_blocks set content = 'new' where id = '${id('11')}'`),
  );
  refused('published block cannot be deleted', () =>
    svc(`delete from source_blocks where id = '${id('11')}'`),
  );
  refused('block cannot be added to a published version', () =>
    svc(
      `insert into source_blocks (version_id, stable_key, kind, section_ref, position, content) values ('${id('02')}','late','prose','1',9,'x')`,
    ),
  );
  refused('block cannot be moved into a published version', () =>
    svc(
      `update source_blocks set version_id = '${id('02')}', position = 8 where id = '${id('13')}'`,
    ),
  );
  refused('published version cannot be unpublished', () =>
    svc(`update source_versions set published_at = null where id = '${id('02')}'`),
  );
  refused('published version cannot be deleted', () =>
    svc(`delete from source_versions where id = '${id('02')}'`),
  );
  refused('licence of a published work cannot be rewritten', () =>
    svc(
      `update source_works set licence = 'other', authors = 'someone else' where id = '${id('01')}'`,
    ),
  );

  works('A forks a visible block', () =>
    ua(
      `insert into workspace_forks (user_id, source_block_id, content) values ('${A}','${id('11')}','my copy')`,
    ),
  );
  refused('A cannot fork an unreviewed block', () =>
    ua(
      `insert into workspace_forks (user_id, source_block_id, content) values ('${A}','${id('12')}','x')`,
    ),
  );
  refused('B cannot create a fork as A', () =>
    ub(
      `insert into workspace_forks (user_id, source_block_id, content) values ('${A}','${id('11')}','x')`,
    ),
  );
  noEffect("B cannot read A's fork", () => ub(`select * from workspace_forks`));
  noEffect("B cannot change A's fork", () => ub(`update workspace_forks set content = 'x'`));
  noEffect("B cannot delete A's fork", () => ub(`delete from workspace_forks`));
  refused('A cannot hand a fork to B', () => ua(`update workspace_forks set user_id = '${B}'`));
  works('A edits their own fork', () => ua(`update workspace_forks set content = 'edited'`));
  refused('enrollment in an unknown course is rejected', () =>
    ua(`insert into course_enrollments (user_id, course_key) values ('${A}','nope')`),
  );
  noEffect("B cannot read A's enrollment", () => ub(`select * from course_enrollments`));

  // Last, because success would wipe data.
  refused('published blocks cannot be truncated', () => svc(`truncate source_blocks cascade`));

  refused('published work cannot be deleted', () =>
    svc(`delete from source_works where id = '${id('01')}'`),
  );
  refused('source versions cannot be truncated', () => svc(`truncate source_versions cascade`));
  refused('source works cannot be truncated', () => svc(`truncate source_works cascade`));
  it('blocks and licence are intact', async () => {
    const kept = await svc(
      `select (select count(*) from source_blocks)::int as blocks, licence from source_works`,
    );
    expect(kept.rows).toEqual([{ blocks: 3, licence: 'CC BY-SA' }]);
  });
  it('earlier enrollment survived the migration', async () => {
    const old = await svc(`select count(*)::int as n from course_enrollments`);
    expect(old.rows).toEqual([{ n: 1 }]);
  });

  it('grants learners only select and insert on enrollments, and anon nothing', async () => {
    const r = await db.query(`select
      has_table_privilege('anon', 'public.course_enrollments', 'select,insert,update,delete,truncate') as anon,
      has_table_privilege('authenticated', 'public.course_enrollments', 'update,delete,truncate') as extra,
      has_table_privilege('authenticated', 'public.course_enrollments', 'select') as can_read,
      has_table_privilege('authenticated', 'public.course_enrollments', 'insert') as can_enroll`);
    expect(r.rows).toEqual([{ anon: false, extra: false, can_read: true, can_enroll: true }]);
  });

  it('loads the semester syllabus for learners, with two subjects still empty', async () => {
    const r = await ua(`select e.slug, count(x.id)::int as lines from exams e
      left join exam_entries x on x.exam_id = e.id group by e.slug order by e.slug`);
    expect(r.rows).toEqual([
      { slug: 'reva-s3-coa', lines: 21 },
      { slug: 'reva-s3-data-structures', lines: 16 },
      { slug: 'reva-s3-dbms', lines: 15 },
      { slug: 'reva-s3-discrete-maths', lines: 0 },
      { slug: 'reva-s3-oop-cpp', lines: 0 },
    ]);
  });

  // The API reads graphs with the caller's token, so RLS must scope these.
  it('shows a learner only their own inquiry graph', async () => {
    const source = '20000000-0000-4000-8000-000000000001';
    const inquiry = '20000000-0000-4000-8000-000000000002';
    const node = '20000000-0000-4000-8000-000000000003';
    await db.exec(`
      insert into learning_sources (id, title, description, content, source_type, duration_minutes, source_reference)
        values ('${source}', 't', 'd', 'c', 'document', 30, 'r');
      insert into inquiries (id, user_id, learning_source_id) values ('${inquiry}', '${A}', '${source}');
      insert into question_nodes (id, inquiry_id, user_question, ai_explanation) values ('${node}', '${inquiry}', 'q', 'a');
      insert into follow_up_questions (question_node_id, position, question_text) values ('${node}', 1, 'f');
      insert into concepts (inquiry_id, name, slug) values ('${inquiry}', 'n', 'n');
      insert into node_concepts (question_node_id, concept_id, role, weight)
        select '${node}', id, 'uses', 1 from concepts;
    `);
    for (const table of [
      'inquiries',
      'question_nodes',
      'follow_up_questions',
      'concepts',
      'node_concepts',
    ]) {
      expect((await ua(`select * from ${table}`)).rows, `owner reads ${table}`).toHaveLength(1);
      expect((await ub(`select * from ${table}`)).rows, `other user reads ${table}`).toHaveLength(
        0,
      );
    }
    for (const table of ['concept_edges', 'concept_link_rejections']) {
      expect(
        (await ua(`select * from ${table}`)).error,
        `owner may query ${table}`,
      ).toBeUndefined();
    }
  });
});
