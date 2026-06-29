import { listMyUploads, findChannelRefsByTopic, getChannelsByIds } from './data';
import { topKeywords } from './keywords';
import type { ChannelSummary } from '@/types/domain';

export type SuggestedCompetitor = ChannelSummary & { matchedOn: string[] };

/**
 * Discover channels that publish content similar to the logged-in user's:
 * extract the channel's top keywords, search YouTube for each, then rank the
 * channels that recur most across results (excluding the user's own channel).
 */
export async function discoverCompetitors(
  token: string,
  ownChannelId: string | null,
  keywords?: string[],
): Promise<{ keywords: string[]; competitors: SuggestedCompetitor[] }> {
  let kws = keywords;
  if (!kws || kws.length === 0) {
    const uploads = await listMyUploads(token, 15);
    kws = topKeywords(uploads, 5);
  }
  if (kws.length === 0) return { keywords: [], competitors: [] };

  // Aggregate channels across the top keyword searches.
  const score = new Map<string, number>();
  const matched = new Map<string, Set<string>>();
  const phrases = kws.slice(0, 4);
  const results = await Promise.all(phrases.map((q) => findChannelRefsByTopic(token, q, 12).catch(() => [])));

  results.forEach((refs, idx) => {
    const phrase = phrases[idx];
    for (const ref of refs) {
      if (ref.channelId === ownChannelId) continue;
      score.set(ref.channelId, (score.get(ref.channelId) ?? 0) + 1);
      if (!matched.has(ref.channelId)) matched.set(ref.channelId, new Set());
      matched.get(ref.channelId)!.add(phrase);
    }
  });

  const ranked = Array.from(score.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id);
  if (!ranked.length) return { keywords: kws, competitors: [] };

  const summaries = await getChannelsByIds(token, ranked);
  const byId = new Map(summaries.map((s) => [s.channelId, s]));
  const competitors: SuggestedCompetitor[] = ranked
    .map((id) => {
      const s = byId.get(id);
      if (!s) return null;
      return { ...s, matchedOn: Array.from(matched.get(id) ?? []) };
    })
    .filter((x): x is SuggestedCompetitor => x !== null)
    .sort((a, b) => b.subscribers - a.subscribers);

  return { keywords: kws, competitors };
}
