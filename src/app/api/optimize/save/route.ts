import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { getVideosByIds } from '@/lib/youtube/data';
import { saveEditedSuggestion } from '@/lib/optimize';
import { prisma } from '@/lib/db';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const videoId = new URL(req.url).searchParams.get('videoId');
  if (!videoId) return NextResponse.json({ error: 'Missing videoId' }, { status: 400 });
  const row = await prisma.videoScore.findUnique({ where: { userId_videoId: { userId: user.id, videoId } } });
  return NextResponse.json({
    edited: row?.editedJson ? JSON.parse(row.editedJson) : null,
    suggestion: row?.suggestionJson ? JSON.parse(row.suggestionJson) : null,
    savedAt: row?.savedAt ?? null,
  });
}

const Body = z.object({
  videoId: z.string().min(1),
  title: z.string().min(1).max(100),
  description: z.string().max(5000),
  tags: z.array(z.string().max(60)).max(40),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = Body.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: 'Invalid changes. Check title, description, and tags.' }, { status: 400 });
  try {
    const token = await getAccessTokenForUser(user.id);
    const [video] = await getVideosByIds(token, [p.data.videoId]);
    if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    const saved = await saveEditedSuggestion(user.id, video, {
      title: p.data.title,
      description: p.data.description,
      tags: p.data.tags,
      reasoning: '',
    });
    return NextResponse.json(saved);
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
