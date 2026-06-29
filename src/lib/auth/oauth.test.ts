import { describe, it, expect, beforeEach } from 'vitest';
import { buildAuthUrl, SCOPES } from './oauth';
beforeEach(() => {
  process.env.GOOGLE_CLIENT_ID = 'cid';
  process.env.GOOGLE_CLIENT_SECRET = 'secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/auth/google/callback';
  process.env.AI_BASE_URL = 'http://x/v1'; process.env.AI_API_KEY = 'k'; process.env.AI_MODEL_ID = 'm';
  process.env.APP_SECRET = 'x'.repeat(32); process.env.DATABASE_URL = 'file:./dev.db';
});

describe('buildAuthUrl', () => {
  it('includes client id, redirect, offline access, state, and read-only scopes', () => {
    const url = new URL(buildAuthUrl('state-123'));
    expect(url.searchParams.get('client_id')).toBe('cid');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('state')).toBe('state-123');
    expect(url.searchParams.get('scope')).toContain('youtube.readonly');
    expect(SCOPES).toContain('https://www.googleapis.com/auth/yt-analytics.readonly');
  });
});
