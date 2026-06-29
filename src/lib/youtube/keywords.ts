import type { VideoSummary } from '@/types/domain';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'for', 'to', 'of', 'in', 'on', 'at', 'by', 'with',
  'is', 'are', 'was', 'be', 'this', 'that', 'it', 'as', 'how', 'why', 'what', 'when', 'your',
  'you', 'my', 'me', 'i', 'we', 'they', 'from', 'into', 'out', 'up', 'do', 'does', 'did',
  'best', 'top', 'new', 'video', 'shorts', 'short', 'vs', 'using', 'get', 'make', 'made',
  'tips', 'guide', 'tutorial', 'review', 'part', 'ep', 'episode', 'official',
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

/**
 * Extract the most frequent meaningful keywords across a channel's videos,
 * weighting tags (explicit signals) above title words.
 */
export function topKeywords(videos: VideoSummary[], limit = 6): string[] {
  const freq = new Map<string, number>();
  const bump = (w: string, by: number) => freq.set(w, (freq.get(w) ?? 0) + by);
  for (const v of videos) {
    for (const t of v.tags) {
      const norm = t.trim().toLowerCase();
      if (norm.length >= 3 && !STOPWORDS.has(norm)) bump(norm, 2);
    }
    for (const w of tokens(v.title)) bump(w, 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .filter(([, n]) => n >= 1)
    .slice(0, limit)
    .map(([w]) => w);
}
