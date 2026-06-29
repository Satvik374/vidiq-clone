import { describe, it, expect, beforeEach } from 'vitest';
import { makeSessionValue, readUserId } from './session';
beforeEach(() => {
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b',
    GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    AI_BASE_URL: 'http://x/v1', AI_API_KEY: 'k', AI_MODEL_ID: 'm',
    APP_SECRET: 'x'.repeat(32), DATABASE_URL: 'file:./dev.db',
  });
});

describe('session value', () => {
  it('round-trips a user id', () => {
    expect(readUserId(makeSessionValue('user-42'))).toBe('user-42');
  });
  it('rejects tampered values', () => {
    expect(readUserId(makeSessionValue('user-42') + 'z')).toBeNull();
    expect(readUserId('garbage')).toBeNull();
  });
});
