import { NextRequest, NextResponse } from 'next/server';
import { exchangeCode, SCOPES } from '@/lib/auth/oauth';
import { encryptSecret } from '@/lib/auth/crypto';
import { setSessionCookie } from '@/lib/auth/session';
import { getMyChannel } from '@/lib/youtube/data';
import { prisma } from '@/lib/db';
import { getEnv } from '@/lib/env';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieState = req.cookies.get('tb_oauth_state')?.value;
  if (!code || !state || state !== cookieState) {
    return NextResponse.redirect(new URL('/login?error=oauth', req.url));
  }
  try {
    const { refreshToken, accessToken, profile } = await exchangeCode(code);
    let channelId: string | undefined;
    try {
      channelId = (await getMyChannel(accessToken)).channelId;
    } catch {
      /* channel optional */
    }
    const user = await prisma.user.upsert({
      where: { googleId: profile.googleId },
      create: { googleId: profile.googleId, email: profile.email, name: profile.name, image: profile.image, channelId },
      update: { email: profile.email, name: profile.name, image: profile.image, channelId },
    });
    const encrypted = encryptSecret(refreshToken, getEnv().appSecret);
    await prisma.oAuthToken.upsert({
      where: { userId: user.id },
      create: { userId: user.id, encryptedRefreshToken: encrypted, scope: SCOPES.join(' ') },
      update: { encryptedRefreshToken: encrypted, scope: SCOPES.join(' ') },
    });
    setSessionCookie(user.id);
    return NextResponse.redirect(new URL('/feed', req.url));
  } catch {
    return NextResponse.redirect(new URL('/login?error=exchange', req.url));
  }
}
