import { describe, it, expect } from 'vitest';
import { scoreVideo, projectScore } from './scoreVideo';
import type { VideoMetadata } from '@/types/domain';

const weak: VideoMetadata = {
  videoId: 'v1', title: 'vid', description: '', tags: [],
  hasCustomThumbnail: false, isShort: false,
};
const strong: VideoMetadata = {
  videoId: 'v2',
  title: 'How to Edit Faster: 7 Premiere Pro Tips That Save Hours',
  description:
    'Learn premiere pro editing fast.\nIn this video we cover 7 tips.\n' +
    'Subscribe https://youtube.com\n00:00 Intro\n01:00 Tip 1\n#editing #premiere',
  tags: Array.from({ length: 12 }, (_, i) => `tag${i}`),
  hasCustomThumbnail: true, isShort: false,
};

describe('scoreVideo', () => {
  it('scores a weak video low and a strong video high', () => {
    expect(scoreVideo(weak).score).toBeLessThan(35);
    expect(scoreVideo(strong).score).toBeGreaterThan(80);
  });
  it('caps at 0..100 and breakdown points never exceed max', () => {
    const r = scoreVideo(strong);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    for (const b of r.breakdown) expect(b.points).toBeLessThanOrEqual(b.max);
  });
  it('is deterministic', () => {
    expect(scoreVideo(strong)).toEqual(scoreVideo(strong));
  });
  it('flags missing title keyword as not ok', () => {
    const item = scoreVideo(weak).breakdown.find((b) => b.id === 'title-length');
    expect(item?.ok).toBe(false);
  });
});

describe('projectScore', () => {
  it('improves the score when the suggestion is better', () => {
    const before = scoreVideo(weak).score;
    const after = projectScore(weak, {
      title: 'How to Edit Faster: 7 Premiere Pro Tips That Save Hours',
      description: strong.description, tags: strong.tags, reasoning: 'x',
    }).score;
    expect(after).toBeGreaterThan(before);
  });
});
