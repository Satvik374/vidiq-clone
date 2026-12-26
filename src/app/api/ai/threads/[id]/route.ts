import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';
import type { ThreadDetail, ThreadMessage } from '@/lib/chat/history';

export const dynamic = 'force-dynamic';

const THREAD_MESSAGE_LIMIT = 200;

type RouteContext = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const row = await prisma.chatThread.findFirst({
    where: { id: params.id, userId: user.id },
    select: {
      id: true,
      title: true,
      messages: {
        orderBy: { createdAt: 'desc' },
        take: THREAD_MESSAGE_LIMIT,
        select: { id: true, role: true, content: true, createdAt: true },
      },
    },
  });
  if (!row) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });

  const messages: ThreadMessage[] = [...row.messages].reverse().map((message) => ({
    id: message.id,
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  }));

  const thread: ThreadDetail = { id: row.id, title: row.title, messages };
  return NextResponse.json({ thread });
}

export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // Scoped to the owner so another user's thread id cannot delete or reveal anything.
  const result = await prisma.chatThread.deleteMany({
    where: { id: params.id, userId: user.id },
  });
  if (result.count === 0) return NextResponse.json({ error: 'Chat not found' }, { status: 404 });

  return NextResponse.json({ ok: true });
}
