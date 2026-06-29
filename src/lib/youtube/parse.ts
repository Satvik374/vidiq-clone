import type { VideoSummary, ChannelSummary } from '@/types/domain';

/* eslint-disable @typescript-eslint/no-explicit-any */

export function isShortByDuration(iso: string): boolean {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return false;
  const secs = +(m[1] || 0) * 3600 + +(m[2] || 0) * 60 + +(m[3] || 0);
  return secs > 0 && secs <= 60;
}

function thumb(t: any): string {
  return t?.medium?.url || t?.high?.url || t?.default?.url || '';
}

export function parseVideoItem(item: any): VideoSummary {
  const s = item.snippet ?? {};
  return {
    videoId: typeof item.id === 'string' ? item.id : item.id?.videoId,
    title: s.title ?? '', description: s.description ?? '', tags: s.tags ?? [],
    thumbnail: thumb(s.thumbnails), views: Number(item.statistics?.viewCount ?? 0),
    publishedAt: s.publishedAt ?? '', isShort: isShortByDuration(item.contentDetails?.duration ?? ''),
  };
}

export function parseChannelItem(item: any): ChannelSummary {
  const s = item.snippet ?? {};
  const st = item.statistics ?? {};
  return {
    channelId: item.id, title: s.title ?? '', thumbnail: thumb(s.thumbnails),
    subscribers: Number(st.subscriberCount ?? 0), views: Number(st.viewCount ?? 0),
    videoCount: Number(st.videoCount ?? 0),
  };
}
