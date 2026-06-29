import { getAccessTokenForUser } from '@/lib/auth/tokens';
import { getMyChannel } from './data';
import type { ChannelSummary } from '@/types/domain';

export async function loadChannelContext(userId: string): Promise<ChannelSummary | undefined> {
  try {
    const t = await getAccessTokenForUser(userId);
    return await getMyChannel(t);
  } catch {
    return undefined;
  }
}
