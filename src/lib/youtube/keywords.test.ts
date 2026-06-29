import { describe, it, expect } from 'vitest';
import { topKeywords } from './keywords';
import type { VideoSummary } from '@/types/domain';

const mk = (title: string, tags: string[] = []): VideoSummary => ({
  videoId: title, title, description: '', tags, thumbnail: '', views: 0, publishedAt: '', isShort: false,
});

describe('topKeywords', () => {
  it('extracts frequent meaningful phrases and drops stopwords', () => {
    const kws = topKeywords([
      mk('Drone Photography Tips for Beginners', ['drone', 'photography']),
      mk('Best Drone Photography Settings', ['drone']),
      mk('How to Edit Drone Photos', ['photography']),
    ]);
    expect(kws.length).toBeGreaterThan(0);
    expect(kws).toContain('drone');
    // stopwords like "for", "to", "the" must not appear
    expect(kws).not.toContain('for');
    expect(kws).not.toContain('to');
  });

  it('returns an empty array when there is no signal', () => {
    expect(topKeywords([])).toEqual([]);
  });
});
