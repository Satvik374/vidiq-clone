import { OAuth2Client } from 'google-auth-library';
import { getEnv } from '@/lib/env';

export const SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];

function client(): OAuth2Client {
  const e = getEnv();
  return new OAuth2Client(e.googleClientId, e.googleClientSecret, e.googleRedirectUri);
}

export function buildAuthUrl(state: string): string {
  return client().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
    include_granted_scopes: true,
  });
}

export async function exchangeCode(code: string) {
  const c = client();
  const { tokens } = await c.getToken(code);
  const ticket = tokens.id_token
    ? await c.verifyIdToken({ idToken: tokens.id_token, audience: getEnv().googleClientId })
    : null;
  const p = ticket?.getPayload();
  if (!tokens.refresh_token) {
    throw new Error('Google did not return a refresh token. Remove the app from your Google account permissions and reconnect.');
  }
  return {
    refreshToken: tokens.refresh_token,
    accessToken: tokens.access_token ?? '',
    expiry: new Date(tokens.expiry_date ?? Date.now() + 3500_000),
    profile: { googleId: p?.sub ?? '', email: p?.email ?? '', name: p?.name, image: p?.picture },
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const c = client();
  c.setCredentials({ refresh_token: refreshToken });
  const { credentials } = await c.refreshAccessToken();
  return {
    accessToken: credentials.access_token ?? '',
    expiry: new Date(credentials.expiry_date ?? Date.now() + 3500_000),
  };
}
