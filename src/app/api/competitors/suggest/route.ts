import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { discoverCompetitors } from '@/lib/youtube/discover';
import { enforceRateLimit } from '@/lib/rateLimit';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = enforceRateLimit(user.id, 'competitorSuggest');
  if (limited) return limited;
  try {
    const token = await getAccessTokenForUser(user.id);
    const result = await discoverCompetitors(token, user.channelId, undefined);
    return NextResponse.json(result);
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
