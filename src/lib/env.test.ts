import { describe, it, expect } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  const ok = {
    GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b',
    GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    AI_BASE_URL: 'http://x/v1', AI_API_KEY: 'k', AI_MODEL_ID: 'm',
    APP_SECRET: 'x'.repeat(32), DATABASE_URL: 'file:./dev.db',
  };
  it('parses a complete env', () => {
    expect(parseEnv(ok).aiModelId).toBe('m');
  });
  it('throws listing every missing key', () => {
    expect(() => parseEnv({})).toThrowError(/GOOGLE_CLIENT_ID/);
  });
  it('rejects a too-short APP_SECRET', () => {
    expect(() => parseEnv({ ...ok, APP_SECRET: 'short' })).toThrowError(/APP_SECRET/);
  });
});
