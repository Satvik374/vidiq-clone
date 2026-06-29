import { describe, it, expect } from 'vitest';
import { findOutliers } from './outliers';
import type { VideoSummary } from '@/types/domain';

const mk = (id: string, views: number): VideoSummary => ({
  videoId: id, title: id, description: '', tags: [], thumbnail: '', views, publishedAt: '', isShort: false,
});

describe('findOutliers', () => {
  it('returns videos far above the median', () => {
    const out = findOutliers([mk('a', 100), mk('b', 110), mk('c', 90), mk('d', 1000)]);
    expect(out.map((v) => v.videoId)).toContain('d');
    expect(out.map((v) => v.videoId)).not.toContain('a');
  });
});
