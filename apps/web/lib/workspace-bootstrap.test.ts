import { describe, expect, it, vi, beforeEach } from 'vitest';

const { getMe, listInquiries } = vi.hoisted(() => ({
  getMe: vi.fn(),
  listInquiries: vi.fn(),
}));
const { getAccessToken } = vi.hoisted(() => ({ getAccessToken: vi.fn() }));

vi.mock('./api-client', () => ({ getMe, listInquiries }));
vi.mock('./auth', () => ({ getAccessToken }));

const ME = { data: { user: { id: 'user-1', isAnonymous: true } } };

async function freshBootstrapSession() {
  vi.resetModules();
  const mod = await import('./workspace-bootstrap');
  return mod.bootstrapSession;
}

beforeEach(() => {
  vi.clearAllMocks();
  getAccessToken.mockResolvedValue('token');
  getMe.mockResolvedValue(ME);
});

describe('bootstrapSession', () => {
  it('returns the most recent existing inquiry when present', async () => {
    const bootstrapSession = await freshBootstrapSession();
    listInquiries.mockResolvedValue({
      data: [{ id: 'inq-existing', userId: 'user-1', learningSourceId: 'src-1', title: null, createdAt: '', updatedAt: '' }],
    });

    const result = await bootstrapSession();

    expect(result).toEqual({ inquiryId: 'inq-existing', userId: 'user-1', isAnonymous: true });
  });

  it('returns null inquiryId for a fresh user without creating a demo inquiry', async () => {
    const bootstrapSession = await freshBootstrapSession();
    listInquiries.mockResolvedValue({ data: [] });

    const result = await bootstrapSession();

    expect(result).toEqual({ inquiryId: null, userId: 'user-1', isAnonymous: true });
  });

  it('shares one in-flight attempt across concurrent callers', async () => {
    const bootstrapSession = await freshBootstrapSession();
    listInquiries.mockResolvedValue({ data: [] });

    const [first, second] = await Promise.all([bootstrapSession(), bootstrapSession()]);

    expect(first).toEqual(second);
    expect(listInquiries).toHaveBeenCalledTimes(1);
    expect(getMe).toHaveBeenCalledTimes(1);
  });
});
