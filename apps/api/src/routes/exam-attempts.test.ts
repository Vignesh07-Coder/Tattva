import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { recordExamAttempt, findPublishedQuiz, listPublishedQuizzes, listExamIdsWithQuizzes, listExamOutlines } =
  vi.hoisted(() => ({
    recordExamAttempt: vi.fn(),
    findPublishedQuiz: vi.fn(),
    listPublishedQuizzes: vi.fn(),
    listExamIdsWithQuizzes: vi.fn(),
    listExamOutlines: vi.fn(),
  }));

vi.mock('../repositories/examAttemptRepository', () => ({ recordExamAttempt }));
vi.mock('../repositories/quizRepository', () => ({ findPublishedQuiz, listPublishedQuizzes, listExamIdsWithQuizzes }));
vi.mock('../repositories/examRepository', () => ({ listExamOutlines }));
vi.mock('../integrations/supabase/client', () => ({
  createRequestScopedClient: vi.fn(),
  getAdminClient: vi.fn(() => ({ admin: true })),
  isSupabaseAdminConfigured: () => true,
}));
vi.mock('../middleware/auth.middleware', () => ({
  requireAuth: (req: { auth?: unknown }, _res: unknown, next: () => void) => {
    req.auth = { userId: 'user-1', isAnonymous: true, accessToken: 'token' };
    next();
  },
}));

import { createApp } from '../app';

const attemptId = '10000000-0000-4000-8000-000000000001';
const question = { id: 'q1', question: 'Q', options: ['a', 'b'], answer: 1, explanation: '', explanationOrigin: 'ai' };

beforeEach(() => {
  vi.clearAllMocks();
  findPublishedQuiz.mockResolvedValue({ rowId: 'row-1', questions: [question] });
});

describe('POST /api/v1/exam-attempts', () => {
  it('scores on the server and ignores a client score or user id', async () => {
    recordExamAttempt.mockResolvedValue({ attemptId, quizId: 'unit-1', score: 0, total: 1, completedAt: 'now' });

    const res = await request(createApp())
      .post('/api/v1/exam-attempts')
      .send({ attemptId, quizId: 'unit-1', answers: { q1: 'a' }, score: 1, userId: 'someone-else' });

    expect(res.status).toBe(200);
    expect(recordExamAttempt).toHaveBeenCalledWith(
      { admin: true },
      { userId: 'user-1', attemptId, quizRowId: 'row-1', quizId: 'unit-1', score: 0, total: 1 },
    );
  });

  it('rejects a partial attempt and an unknown quiz', async () => {
    const app = createApp();
    const partial = await request(app).post('/api/v1/exam-attempts').send({ attemptId, quizId: 'unit-1', answers: {} });
    findPublishedQuiz.mockResolvedValue(null);
    const unknown = await request(app)
      .post('/api/v1/exam-attempts')
      .send({ attemptId, quizId: 'nope', answers: { q1: 'a' } });

    expect([partial.status, unknown.status]).toEqual([400, 400]);
    expect(recordExamAttempt).not.toHaveBeenCalled();
  });
});

describe('quizzes', () => {
  it('returns a published quiz, or 404', async () => {
    const app = createApp();
    expect((await request(app).get('/api/v1/quizzes/unit-1')).body.data.questions).toEqual([question]);
    findPublishedQuiz.mockResolvedValue(null);
    expect((await request(app).get('/api/v1/quizzes/nope')).status).toBe(404);
  });

  it('keeps a quiz-only subject out of the syllabus list', async () => {
    listExamOutlines.mockResolvedValue([
      { id: 'quiz-only', entries: [] },
      { id: 'no-syllabus', entries: [] },
      { id: 'both', entries: [{}] },
    ]);
    listExamIdsWithQuizzes.mockResolvedValue(new Set(['quiz-only', 'both']));

    const res = await request(createApp()).get('/api/v1/exams');

    expect(res.body.data.map((e: { id: string }) => e.id)).toEqual(['no-syllabus', 'both']);
  });
});
