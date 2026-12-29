import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { getChannelByQuery, getChannelsByIds } from '@/lib/youtube/data';
import { prisma } from '@/lib/db';
import type { ChannelSummary } from '@/types/domain';
import { enforceRateLimit } from '@/lib/rateLimit';

const Body = z.object({
  handleOrUrl: z.string().min(1).optional(),
  channelId: z.string().min(1).optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const competitors = await prisma.competitor.findMany({ where: { userId: user.id }, orderBy: { addedAt: 'desc' } });
  return NextResponse.json({ competitors });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = enforceRateLimit(user.id, 'competitorAdd');
  if (limited) return limited;
  const p = Body.safeParse(await req.json());
  if (!p.success || (!p.data.handleOrUrl && !p.data.channelId)) {
    return NextResponse.json({ error: 'Enter a channel URL or @handle.' }, { status: 400 });
  }
  try {
    const token = await getAccessTokenForUser(user.id);
    let ch: ChannelSummary | null = null;
    if (p.data.channelId) {
      ch = (await getChannelsByIds(token, [p.data.channelId]))[0] ?? null;
    } else if (p.data.handleOrUrl) {
      ch = await getChannelByQuery(token, p.data.handleOrUrl);
    }
    if (!ch) return NextResponse.json({ error: 'Channel not found.' }, { status: 404 });
    const competitor = await prisma.competitor.upsert({
      where: { userId_channelId: { userId: user.id, channelId: ch.channelId } },
      create: { userId: user.id, channelId: ch.channelId, title: ch.title, thumbnail: ch.thumbnail },
      update: { title: ch.title, thumbnail: ch.thumbnail },
    });
    return NextResponse.json({ competitor, stats: ch });
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
