import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { getVideosByIds } from '@/lib/youtube/data';
import { optimizeVideo } from '@/lib/optimize';
import { enforceRateLimit } from '@/lib/rateLimit';

const Body = z.object({ videoId: z.string().min(1), force: z.boolean().optional() });

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = enforceRateLimit(user.id, 'optimize');
  if (limited) return limited;
  const p = Body.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  if (p.data.force) {
    // Forced runs bypass the score cache and always spend an AI call.
    const forceLimited = enforceRateLimit(user.id, 'optimizeForce');
    if (forceLimited) return forceLimited;
  }
  try {
    const token = await getAccessTokenForUser(user.id);
    const [video] = await getVideosByIds(token, [p.data.videoId]);
    if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    return NextResponse.json(await optimizeVideo(user.id, video, p.data.force));
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
