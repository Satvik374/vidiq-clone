import { NextResponse } from 'next/server';

/**
 * Per-user rate limits for the endpoints that spend the owner's AI budget or
 * YouTube API quota. TubeBoost is a single-instance app (SQLite via Prisma),
 * so an in-process sliding window is the right weight: no extra service, and
 * limits reset on restart, which is acceptable for abuse/cost protection.
 *
 * Every expensive route must check its bucket after authentication and
 * before doing upstream work. A single authenticated account (or a stolen
 * session cookie, or a cross-site top-level GET against /api/feed) could
 * otherwise loop these endpoints and burn the owner's AI key and YouTube
 * quota: one /api/feed load can fan out to ten AI optimizations, and one
 * competitor suggestion runs several YouTube searches.
 */
export interface RateLimitRule {
  /** Maximum requests allowed inside the window. */
  limit: number;
  /** Sliding-window length in milliseconds. */
  windowMs: number;
}

export const RATE_LIMITS = {
  /** Streaming AI chat completions. */
  aiChat: { limit: 20, windowMs: 60_000 },
  /** AI keyword/title research calls. */
  aiResearch: { limit: 10, windowMs: 60_000 },
  /** Optimize lookups (usually served from the score cache). */
  optimize: { limit: 30, windowMs: 60_000 },
  /** Forced re-optimizations bypass the cache and always call the AI. */
  optimizeForce: { limit: 5, windowMs: 60_000 },
  /** Feed loads fan out to per-video optimization plus YouTube calls. */
  feed: { limit: 6, windowMs: 60_000 },
  /** Competitor discovery runs several YouTube searches per call. */
  competitorSuggest: { limit: 6, windowMs: 60_000 },
  /** Adding a competitor runs a YouTube channel search. */
  competitorAdd: { limit: 20, windowMs: 60_000 },
  /** Uploads listing spends YouTube quota on every call. */
  youtubeVideos: { limit: 30, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

export interface RateLimitResult {
  allowed: boolean;
  /** Requests still available in the window after this one. */
  remaining: number;
  /** Seconds until the oldest in-window request expires (0 when allowed). */
  retryAfterSeconds: number;
}

const hits = new Map<string, number[]>();

/** Drop expired timestamps; delete the bucket when nothing is left. */
function prune(key: string, cutoff: number): number[] {
  const kept = (hits.get(key) ?? []).filter((t) => t > cutoff);
  if (kept.length === 0) hits.delete(key);
  else hits.set(key, kept);
  return kept;
}

/**
 * Record one request against `key` and report whether it is allowed.
 * Denied requests are not recorded, so retrying early cannot extend the
 * lockout beyond the original window.
 */
export function checkRateLimit(key: string, rule: RateLimitRule, now: number = Date.now()): RateLimitResult {
  const cutoff = now - rule.windowMs;
  // Bound memory: sweep expired buckets if the map grows unexpectedly
  // (many distinct users). Normal operation stays far below this.
  if (hits.size > 10_000) {
    for (const k of Array.from(hits.keys())) prune(k, cutoff);
  }
  const recent = prune(key, cutoff);
  if (recent.length >= rule.limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((recent[0] + rule.windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  recent.push(now);
  hits.set(key, recent);
  return { allowed: true, remaining: rule.limit - recent.length, retryAfterSeconds: 0 };
}

/**
 * Route helper: returns a 429 response when `userId` is over the bucket's
 * limit, or null when the request may proceed.
 */
export function enforceRateLimit(userId: string, bucket: RateLimitBucket): NextResponse | null {
  const result = checkRateLimit(`${bucket}:${userId}`, RATE_LIMITS[bucket]);
  if (result.allowed) return null;
  return NextResponse.json(
    { error: 'Too many requests. Please wait a moment and try again.' },
    { status: 429, headers: { 'retry-after': String(result.retryAfterSeconds) } },
  );
}

/** Test-only: clear all recorded hits between cases. */
export function resetRateLimitsForTests(): void {
  hits.clear();
}
