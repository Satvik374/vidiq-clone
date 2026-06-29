import { parseVideoItem, parseChannelItem } from './parse';
import type { VideoSummary, ChannelSummary } from '@/types/domain';

/* eslint-disable @typescript-eslint/no-explicit-any */

const API = 'https://www.googleapis.com/youtube/v3';

async function yt(token: string, path: string, params: Record<string, string>) {
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`YouTube API ${path} failed (${res.status})`);
  return res.json();
}

export async function getMyChannel(token: string): Promise<ChannelSummary & { uploadsPlaylist: string }> {
  const d = await yt(token, 'channels', { part: 'snippet,statistics,contentDetails', mine: 'true' });
  const item = d.items?.[0];
  if (!item) throw new Error('No channel found for this account.');
  return { ...parseChannelItem(item), uploadsPlaylist: item.contentDetails.relatedPlaylists.uploads };
}

export async function listMyUploads(token: string, max = 12): Promise<VideoSummary[]> {
  const ch = await getMyChannel(token);
  const pl = await yt(token, 'playlistItems', { part: 'contentDetails', playlistId: ch.uploadsPlaylist, maxResults: String(max) });
  const ids = (pl.items ?? []).map((i: any) => i.contentDetails.videoId).join(',');
  if (!ids) return [];
  return getVideosByIds(token, ids.split(','));
}

export async function getVideosByIds(token: string, ids: string[]): Promise<VideoSummary[]> {
  const d = await yt(token, 'videos', { part: 'snippet,contentDetails,statistics', id: ids.join(',') });
  return (d.items ?? []).map(parseVideoItem);
}

export async function searchVideos(token: string, q: string, max = 10): Promise<VideoSummary[]> {
  const d = await yt(token, 'search', { part: 'snippet', q, type: 'video', maxResults: String(max), order: 'relevance' });
  const ids = (d.items ?? []).map((i: any) => i.id.videoId).filter(Boolean);
  return ids.length ? getVideosByIds(token, ids) : [];
}

export async function getChannelByQuery(token: string, handleOrUrl: string): Promise<ChannelSummary | null> {
  const handle = handleOrUrl.trim().replace(/^https?:\/\/(www\.)?youtube\.com\//i, '').replace(/^@/, '').split(/[/?]/)[0];
  const d = await yt(token, 'search', { part: 'snippet', q: handle, type: 'channel', maxResults: '1' });
  const id = d.items?.[0]?.id?.channelId;
  if (!id) return null;
  const c = await yt(token, 'channels', { part: 'snippet,statistics', id });
  return c.items?.[0] ? parseChannelItem(c.items[0]) : null;
}

/** Return the channels behind the top search results for a topic (channelId + title). */
export async function findChannelRefsByTopic(
  token: string,
  q: string,
  max = 12,
): Promise<{ channelId: string; title: string }[]> {
  const d = await yt(token, 'search', { part: 'snippet', q, type: 'video', maxResults: String(max), order: 'viewCount' });
  return (d.items ?? [])
    .map((i: any) => ({ channelId: i.snippet?.channelId as string, title: i.snippet?.channelTitle as string }))
    .filter((c: { channelId?: string }) => Boolean(c.channelId));
}

/** Fetch full channel summaries for a list of channel ids (single batched call). */
export async function getChannelsByIds(token: string, ids: string[]): Promise<ChannelSummary[]> {
  if (!ids.length) return [];
  const d = await yt(token, 'channels', { part: 'snippet,statistics', id: ids.slice(0, 50).join(',') });
  return (d.items ?? []).map(parseChannelItem);
}
