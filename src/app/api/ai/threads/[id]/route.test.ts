// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { DELETE, GET } from './route';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';

vi.mock('@/lib/auth/currentUser', () => ({ getCurrentUser: vi.fn() }));
vi.mock('@/lib/db', () => ({
  prisma: {
    chatThread: { findFirst: vi.fn(), deleteMany: vi.fn() },
  },
}));

const user = { id: 'user-a', email: 'a@example.com' };
const context = (id: string) => ({ params: { id } });
const request = () => new NextRequest('http://localhost/api/ai/threads/thread-1');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/ai/threads/[id]', () => {
  it('rejects a signed-out caller', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    const res = await GET(request(), context('thread-1'));

    expect(res.status).toBe(401);
    expect(prisma.chatThread.findFirst).not.toHaveBeenCalled();
  });

  it('returns 404 when the thread does not belong to the caller', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(user as never);
    vi.mocked(prisma.chatThread.findFirst).mockResolvedValue(null);

    const res = await GET(request(), context('thread-of-user-b'));

    expect(res.status).toBe(404);
    expect(prisma.chatThread.findFirst).toHaveBeenCalledWith({
      where: { id: 'thread-of-user-b', userId: user.id },
      select: {
        id: true,
        title: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 200,
          select: { id: true, role: true, content: true, createdAt: true },
        },
      },
    });
  });

  it('returns the newest messages in reading order', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(user as never);
    vi.mocked(prisma.chatThread.findFirst).mockResolvedValue({
      id: 'thread-1',
      title: 'First question',
      messages: [
        { id: 'm2', role: 'assistant', content: 'second', createdAt: new Date('2026-12-26T08:01:00.000Z') },
        { id: 'm1', role: 'user', content: 'first', createdAt: new Date('2026-12-26T08:00:00.000Z') },
      ],
    } as never);

    const res = await GET(request(), context('thread-1'));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.thread).toEqual({
      id: 'thread-1',
      title: 'First question',
      messages: [
        { id: 'm1', role: 'user', content: 'first', createdAt: '2026-12-26T08:00:00.000Z' },
        { id: 'm2', role: 'assistant', content: 'second', createdAt: '2026-12-26T08:01:00.000Z' },
      ],
    });
  });
});

describe('DELETE /api/ai/threads/[id]', () => {
  it('rejects a signed-out caller', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    const res = await DELETE(request(), context('thread-1'));

    expect(res.status).toBe(401);
    expect(prisma.chatThread.deleteMany).not.toHaveBeenCalled();
  });

  it('only deletes a thread owned by the caller', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(user as never);
    vi.mocked(prisma.chatThread.deleteMany).mockResolvedValue({ count: 0 });

    const res = await DELETE(request(), context('thread-of-user-b'));

    expect(res.status).toBe(404);
    expect(prisma.chatThread.deleteMany).toHaveBeenCalledWith({
      where: { id: 'thread-of-user-b', userId: user.id },
    });
  });

  it('deletes an owned thread', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(user as never);
    vi.mocked(prisma.chatThread.deleteMany).mockResolvedValue({ count: 1 });

    const res = await DELETE(request(), context('thread-1'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
