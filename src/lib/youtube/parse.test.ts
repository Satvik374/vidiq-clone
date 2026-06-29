import { describe, it, expect } from 'vitest';
import { parseVideoItem, parseChannelItem, isShortByDuration } from './parse';

describe('isShortByDuration', () => {
  it('treats <=60s as short', () => {
    expect(isShortByDuration('PT45S')).toBe(true);
    expect(isShortByDuration('PT1M5S')).toBe(false);
    expect(isShortByDuration('PT1H2M')).toBe(false);
  });
});

describe('parseVideoItem', () => {
  it('maps a videos.list item to VideoSummary', () => {
    const item = {
      id: 'abc',
      snippet: { title: 'T', description: 'D', tags: ['a', 'b'],
        thumbnails: { medium: { url: 'http://thumb' } }, publishedAt: '2024-01-01T00:00:00Z' },
      contentDetails: { duration: 'PT30S' },
      statistics: { viewCount: '1234' },
    };
    const v = parseVideoItem(item);
    expect(v).toMatchObject({ videoId: 'abc', title: 'T', tags: ['a', 'b'], views: 1234, isShort: true, thumbnail: 'http://thumb' });
  });
});

describe('parseChannelItem', () => {
  it('maps a channels.list item to ChannelSummary', () => {
    const item = { id: 'c1', snippet: { title: 'Chan', thumbnails: { default: { url: 'http://t' } } },
      statistics: { subscriberCount: '100', viewCount: '5000', videoCount: '42' } };
    expect(parseChannelItem(item)).toEqual({ channelId: 'c1', title: 'Chan', thumbnail: 'http://t', subscribers: 100, views: 5000, videoCount: 42 });
  });
});
