import { prisma } from '@/lib/db';
import { decryptSecret } from './crypto';
import { refreshAccessToken } from './oauth';
import { getEnv } from '@/lib/env';

export class NeedsReconnect extends Error {}

export async function getAccessTokenForUser(userId: string): Promise<string> {
  const row = await prisma.oAuthToken.findUnique({ where: { userId } });
  if (!row) throw new NeedsReconnect('No YouTube connection on file.');
  try {
    const refreshToken = decryptSecret(row.encryptedRefreshToken, getEnv().appSecret);
    const { accessToken, expiry } = await refreshAccessToken(refreshToken);
    await prisma.oAuthToken.update({ where: { userId }, data: { accessTokenExpiry: expiry } });
    return accessToken;
  } catch {
    throw new NeedsReconnect('Could not refresh YouTube access. Please reconnect.');
  }
}
