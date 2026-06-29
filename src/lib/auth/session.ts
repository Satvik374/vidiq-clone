import { cookies } from 'next/headers';
import { sign, verify } from './crypto';
import { getEnv } from '@/lib/env';

export const SESSION_COOKIE = 'tb_session';

export function makeSessionValue(userId: string): string {
  return sign(userId, getEnv().appSecret);
}
export function readUserId(value: string): string | null {
  return verify(value, getEnv().appSecret);
}

export function setSessionCookie(userId: string) {
  cookies().set(SESSION_COOKIE, makeSessionValue(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}
export function clearSessionCookie() {
  cookies().delete(SESSION_COOKIE);
}
export async function getSessionUserId(): Promise<string | null> {
  const c = cookies().get(SESSION_COOKIE)?.value;
  return c ? readUserId(c) : null;
}
