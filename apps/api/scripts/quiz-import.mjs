/**
 * Turns subject quiz files into SQL. It never connects to a database: review the
 * output, then run it. Running the same output twice changes nothing.
 *
 *   node apps/api/scripts/quiz-import.mjs supabase/quiz-content/java.json > import.sql
 *
 * File format: see supabase/quiz-content/README.md.
 */
import { readFileSync } from 'node:fs';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const text = (value) => (value === null || value === undefined ? 'null' : `'${String(value).replaceAll("'", "''")}'`);
const int = (value) => (value === null || value === undefined ? 'null' : String(value));

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function subjectSql(file) {
  const { exam, questions, quizzes } = JSON.parse(readFileSync(file, 'utf8'));
  check(SLUG.test(exam?.slug), `${file}: bad exam slug`);
  check(exam.title && exam.institution && Number.isInteger(exam.semester), `${file}: exam needs title, institution, semester`);
  const examId = `(select id from public.exams where slug = ${text(exam.slug)})`;
  const sql = [
    `insert into public.exams (slug, category, title, institution, semester) values
  (${text(exam.slug)}, 'semester', ${text(exam.title)}, ${text(exam.institution)}, ${int(exam.semester)})
on conflict (slug) do nothing;`,
  ];

  const byId = new Map();
  for (const q of questions) {
    const where = `${file}: question ${q.id}`;
    check(q.id && !byId.has(q.id), `${where}: missing or repeated id`);
    check(q.question && q.origin, `${where}: needs question and origin`);
    check(Array.isArray(q.options) && q.options.length >= 2 && new Set(q.options).size === q.options.length, `${where}: needs distinct options`);
    check(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${where}: answer out of range`);
    check(['source', 'ai', 'human'].includes(q.explanationOrigin), `${where}: explanationOrigin must be source, ai or human`);
    byId.set(q.id, q);
    sql.push(
      `insert into public.questions (exam_id, slug, prompt, options, answer_index, explanation, explanation_origin, origin) values
  (${examId}, ${text(q.id)}, ${text(q.question)}, ${text(JSON.stringify(q.options))}::jsonb, ${int(q.answer)}, ${text(q.explanation ?? '')}, ${text(q.explanationOrigin)}, ${text(q.origin)})
on conflict (exam_id, slug) do update set prompt = excluded.prompt, options = excluded.options, answer_index = excluded.answer_index,
  explanation = excluded.explanation, explanation_origin = excluded.explanation_origin, origin = excluded.origin;`,
    );
  }

  quizzes.forEach((quiz, index) => {
    const where = `${file}: quiz ${quiz.slug}`;
    check(SLUG.test(quiz.slug) && quiz.title && quiz.items?.length, `${where}: needs slug, title and items`);
    check(['draft', 'published', 'archived'].includes(quiz.status), `${where}: bad status`);
    const quizId = `(select id from public.quizzes where slug = ${text(quiz.slug)})`;
    sql.push(
      `insert into public.quizzes (slug, exam_id, title, unit_position, position, status) values
  (${text(quiz.slug)}, ${examId}, ${text(quiz.title)}, ${int(quiz.unit)}, ${index + 1}, ${text(quiz.status)})
on conflict (slug) do update set title = excluded.title, unit_position = excluded.unit_position,
  position = excluded.position, status = excluded.status;`,
      `delete from public.quiz_questions where quiz_id = ${quizId};`,
    );
    const rows = quiz.items.map((item, n) => {
      const [id, order] = Array.isArray(item) ? item : [item, null];
      const question = byId.get(id);
      check(question, `${where}: unknown question ${id}`);
      check(!order || [...order].sort((a, b) => a - b).join() === question.options.map((_, i) => i).join(), `${where}: bad option order for ${id}`);
      return `  (${quizId}, (select id from public.questions where exam_id = ${examId} and slug = ${text(id)}), ${n + 1}, ${order ? `'{${order.join(',')}}'` : 'null'})`;
    });
    sql.push(`insert into public.quiz_questions (quiz_id, question_id, position, option_order) values\n${rows.join(',\n')};`);
  });

  return `-- ${exam.title}\n${sql.join('\n')}`;
}

const files = process.argv.slice(2);
check(files.length > 0, 'Usage: node quiz-import.mjs <subject.json>...');
process.stdout.write(`begin;\n${files.map(subjectSql).join('\n\n')}\ncommit;\n`);
