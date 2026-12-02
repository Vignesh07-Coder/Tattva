import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listEnrollmentsForUser, enrollUserInCourse } = vi.hoisted(() => ({
  listEnrollmentsForUser: vi.fn(),
  enrollUserInCourse: vi.fn(),
}));

vi.mock('../repositories/enrollmentRepository', () => ({ listEnrollmentsForUser, enrollUserInCourse }));
vi.mock('../integrations/supabase/client', () => ({
  createRequestScopedClient: vi.fn(() => ({ scoped: true })),
  getAdminClient: vi.fn(),
  isSupabaseAdminConfigured: () => false,
}));
vi.mock('../middleware/auth.middleware', () => ({
  requireAuth: (req: { auth?: unknown }, _res: unknown, next: () => void) => {
    req.auth = { userId: 'user-1', isAnonymous: true, accessToken: 'token' };
    next();
  },
}));

import { createApp } from '../app';

const ENROLLMENT = { courseKey: 'maths-for-ml', enrolledAt: '2026-12-02T10:00:00.000Z' };

beforeEach(() => vi.clearAllMocks());

describe('GET /api/v1/enrollments', () => {
  it('returns the caller\'s enrollments', async () => {
    listEnrollmentsForUser.mockResolvedValue([ENROLLMENT]);

    const res = await request(createApp()).get('/api/v1/enrollments');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [ENROLLMENT] });
    expect(listEnrollmentsForUser).toHaveBeenCalledWith({ scoped: true }, 'user-1');
  });
});

describe('POST /api/v1/enrollments', () => {
  it('enrolls the verified caller, never a user id from the body', async () => {
    enrollUserInCourse.mockResolvedValue(ENROLLMENT);

    const res = await request(createApp())
      .post('/api/v1/enrollments')
      .send({ courseKey: 'maths-for-ml', userId: 'someone-else' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: ENROLLMENT });
    expect(enrollUserInCourse).toHaveBeenCalledWith({ scoped: true }, 'user-1', 'maths-for-ml');
  });

  it('rejects a course that does not exist', async () => {
    const res = await request(createApp()).post('/api/v1/enrollments').send({ courseKey: 'made-up' });

    expect(res.status).toBe(400);
    expect(enrollUserInCourse).not.toHaveBeenCalled();
  });

  it('rejects a missing course', async () => {
    const res = await request(createApp()).post('/api/v1/enrollments').send({});

    expect(res.status).toBe(400);
    expect(enrollUserInCourse).not.toHaveBeenCalled();
  });
});
