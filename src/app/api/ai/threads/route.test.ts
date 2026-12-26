// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from './route';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';

vi.mock('@/lib/auth/currentUser', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/db', () => ({
  prisma: {
    chatThread: { findMany: vi.fn() },
  },
}));

const user = { id: 'user-a', email: 'a@example.com' };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/ai/threads', () => {
  it('rejects a signed-out caller', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    const res = await GET();

    expect(res.status).toBe(401);
    expect(prisma.chatThread.findMany).not.toHaveBeenCalled();
  });

  it('returns only the caller threads, newest activity first, with a preview', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(user as never);
    vi.mocked(prisma.chatThread.findMany).mockResolvedValue([
      {
        id: 'thread-old',
        title: 'Old topic',
        updatedAt: new Date('2026-12-20T10:00:00.000Z'),
        messages: [{ content: 'older   answer', createdAt: new Date('2026-12-21T10:00:00.000Z') }],
      },
      {
        id: 'thread-new',
        title: 'New topic',
        updatedAt: new Date('2026-12-24T10:00:00.000Z'),
        messages: [{ content: 'latest answer', createdAt: new Date('2026-12-26T08:00:00.000Z') }],
      },
    ] as never);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(prisma.chatThread.findMany).toHaveBeenCalledWith({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        title: true,
        updatedAt: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, createdAt: true },
        },
      },
    });
    expect(body.threads).toEqual([
      {
        id: 'thread-new',
        title: 'New topic',
        preview: 'latest answer',
        updatedAt: '2026-12-26T08:00:00.000Z',
      },
      {
        id: 'thread-old',
        title: 'Old topic',
        preview: 'older answer',
        updatedAt: '2026-12-21T10:00:00.000Z',
      },
    ]);
  });
});
