import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';
import { toThreadSummaries } from '@/lib/chat/history';

export const dynamic = 'force-dynamic';

const THREAD_PAGE_SIZE = 50;

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const rows = await prisma.chatThread.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: THREAD_PAGE_SIZE,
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

  return NextResponse.json({ threads: toThreadSummaries(rows) });
}
