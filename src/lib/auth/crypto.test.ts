import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret, sign, verify } from './crypto';
const KEY = 'x'.repeat(32);

describe('crypto', () => {
  it('round-trips encryption', () => {
    const c = encryptSecret('refresh-token-123', KEY);
    expect(c).not.toContain('refresh-token-123');
    expect(decryptSecret(c, KEY)).toBe('refresh-token-123');
  });
  it('fails to decrypt with a different key', () => {
    const c = encryptSecret('secret', KEY);
    expect(() => decryptSecret(c, 'y'.repeat(32))).toThrow();
  });
  it('signs and verifies, rejecting tampering', () => {
    const s = sign('user-1', KEY);
    expect(verify(s, KEY)).toBe('user-1');
    expect(verify(s + 'x', KEY)).toBeNull();
  });
});
