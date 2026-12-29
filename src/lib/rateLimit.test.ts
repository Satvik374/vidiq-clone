// @vitest-environment node
import { describe, it, expect, beforeEach } from 'vitest';
import {
  checkRateLimit,
  enforceRateLimit,
  resetRateLimitsForTests,
  RATE_LIMITS,
} from './rateLimit';

beforeEach(() => resetRateLimitsForTests());

describe('checkRateLimit', () => {
  const rule = { limit: 3, windowMs: 60_000 };

  it('allows up to the limit, then denies with a retry delay', () => {
    const t0 = 1_000_000;
    expect(checkRateLimit('k', rule, t0)).toEqual({ allowed: true, remaining: 2, retryAfterSeconds: 0 });
    expect(checkRateLimit('k', rule, t0 + 1000).allowed).toBe(true);
    expect(checkRateLimit('k', rule, t0 + 2000).remaining).toBe(0);
    const denied = checkRateLimit('k', rule, t0 + 3000);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    // Oldest hit (t0) leaves the window at t0 + 60s, i.e. 57s after t0 + 3s.
    expect(denied.retryAfterSeconds).toBe(57);
  });

  it('does not record denied requests, so retries cannot extend the lockout', () => {
    const t0 = 2_000_000;
    for (let i = 0; i < 3; i++) checkRateLimit('k', rule, t0);
    // Hammering while denied must not push the reset time out.
    for (let i = 0; i < 10; i++) checkRateLimit('k', rule, t0 + 30_000);
    expect(checkRateLimit('k', rule, t0 + 60_001).allowed).toBe(true);
  });

  it('slides: hits expire individually, not in fixed blocks', () => {
    const t0 = 3_000_000;
    checkRateLimit('k', rule, t0);
    checkRateLimit('k', rule, t0 + 50_000);
    checkRateLimit('k', rule, t0 + 55_000);
    expect(checkRateLimit('k', rule, t0 + 59_000).allowed).toBe(false);
    // Only the first hit has expired at t0 + 61s, freeing exactly one slot.
    expect(checkRateLimit('k', rule, t0 + 61_000).allowed).toBe(true);
    expect(checkRateLimit('k', rule, t0 + 61_000).allowed).toBe(false);
  });

  it('keeps buckets independent per key', () => {
    const t0 = 4_000_000;
    for (let i = 0; i < 3; i++) checkRateLimit('aiChat:user-a', rule, t0);
    expect(checkRateLimit('aiChat:user-a', rule, t0).allowed).toBe(false);
    expect(checkRateLimit('aiChat:user-b', rule, t0).allowed).toBe(true);
    expect(checkRateLimit('feed:user-a', rule, t0).allowed).toBe(true);
  });
});

describe('enforceRateLimit', () => {
  it('returns null while under the limit', () => {
    expect(enforceRateLimit('user-a', 'aiResearch')).toBeNull();
  });

  it('returns a 429 with Retry-After once the bucket is exhausted', async () => {
    const { limit } = RATE_LIMITS.aiResearch;
    for (let i = 0; i < limit; i++) {
      expect(enforceRateLimit('user-a', 'aiResearch')).toBeNull();
    }
    const res = enforceRateLimit('user-a', 'aiResearch');
    expect(res).not.toBeNull();
    expect(res!.status).toBe(429);
    const retryAfter = Number(res!.headers.get('retry-after'));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    await expect(res!.json()).resolves.toMatchObject({ error: expect.stringContaining('Too many requests') });
    // A different user is unaffected.
    expect(enforceRateLimit('user-b', 'aiResearch')).toBeNull();
  });

  it('gives forced re-optimization a stricter bucket than cached lookups', () => {
    expect(RATE_LIMITS.optimizeForce.limit).toBeLessThan(RATE_LIMITS.optimize.limit);
    expect(RATE_LIMITS.feed.limit).toBeLessThan(RATE_LIMITS.youtubeVideos.limit);
  });
});
