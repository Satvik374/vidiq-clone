import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { listMyUploads } from '@/lib/youtube/data';
import { optimizeVideo } from '@/lib/optimize';
import { enforceRateLimit } from '@/lib/rateLimit';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = enforceRateLimit(user.id, 'feed');
  if (limited) return limited;
  try {
    const token = await getAccessTokenForUser(user.id);
    const videos = await listMyUploads(token, 10);
    const cards = [];
    for (const v of videos) {
      try {
        cards.push({ ...(await optimizeVideo(user.id, v)), video: v });
      } catch {
        /* skip a failed card */
      }
    }
    return NextResponse.json({ cards });
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
