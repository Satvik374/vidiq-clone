import type { VideoMetadata, ChannelSummary } from '@/types/domain';
import type { ChatMsg } from './client';

export function chatSystemPrompt(channel?: ChannelSummary): ChatMsg {
  const ctx = channel
    ? `The user's channel is "${channel.title}" with ${channel.subscribers} subscribers and ${channel.videoCount} videos.`
    : 'The user has not connected a channel yet.';
  return { role: 'system', content: `You are TubeBoost, an expert YouTube growth and SEO coach. ${ctx} Be concise, specific, and actionable.` };
}

export function optimizePrompt(meta: VideoMetadata): ChatMsg[] {
  return [
    { role: 'system', content: 'You optimize YouTube metadata for search and click-through. Reply ONLY with JSON: {"title": string (<=70 chars), "description": string (>=200 chars, include 00:00 chapters, a link, and 2-3 #hashtags), "tags": string[] (8-20), "reasoning": string}.' },
    { role: 'user', content: `Optimize this ${meta.isShort ? 'Short' : 'video'}.\nTITLE: ${meta.title}\nDESCRIPTION: ${meta.description}\nTAGS: ${meta.tags.join(', ')}` },
  ];
}

export function researchPrompt(topic: string): ChatMsg[] {
  return [
    { role: 'system', content: 'You are a YouTube keyword researcher. Reply ONLY with JSON: {"keywords": [{"phrase": string, "interest": "low"|"medium"|"high", "competition": "low"|"medium"|"high"}], "titleIdeas": string[] }. Provide 8-12 keywords and 6 titleIdeas.' },
    { role: 'user', content: `Topic: ${topic}` },
  ];
}
