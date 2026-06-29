import { z } from 'zod';
import { prisma } from '@/lib/db';
import { scoreVideo, projectScore } from '@/lib/score/scoreVideo';
import { aiJson } from '@/lib/ai/client';
import { optimizePrompt } from '@/lib/ai/prompts';
import type { VideoSummary, OptimizeResult, VideoMetadata, Suggestion } from '@/types/domain';

const SuggestionSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  tags: z.array(z.string()).max(40),
  reasoning: z.string().default(''),
});

export function toMeta(v: VideoSummary): VideoMetadata {
  return {
    videoId: v.videoId,
    title: v.title,
    description: v.description,
    tags: v.tags,
    hasCustomThumbnail: Boolean(v.thumbnail),
    isShort: v.isShort,
  };
}

export type OptimizePayload = OptimizeResult & { videoId: string; edited: Suggestion | null };

export async function optimizeVideo(userId: string, v: VideoSummary, force = false): Promise<OptimizePayload> {
  const meta = toMeta(v);
  if (!force) {
    const cached = await prisma.videoScore.findUnique({
      where: { userId_videoId: { userId, videoId: v.videoId } },
    });
    if (cached) {
      const suggestion = JSON.parse(cached.suggestionJson) as Suggestion;
      const edited = cached.editedJson ? (JSON.parse(cached.editedJson) as Suggestion) : null;
      return {
        videoId: v.videoId,
        current: scoreVideo(meta),
        suggestion,
        projected: projectScore(meta, suggestion),
        edited,
      };
    }
  }
  const current = scoreVideo(meta);
  const suggestion = await aiJson(optimizePrompt(meta), SuggestionSchema);
  const projected = projectScore(meta, suggestion);
  await prisma.videoScore.upsert({
    where: { userId_videoId: { userId, videoId: v.videoId } },
    create: {
      userId,
      videoId: v.videoId,
      currentScore: current.score,
      projectedScore: projected.score,
      suggestionJson: JSON.stringify(suggestion),
    },
    update: {
      currentScore: current.score,
      projectedScore: projected.score,
      suggestionJson: JSON.stringify(suggestion),
    },
  });
  return { videoId: v.videoId, current, suggestion, projected, edited: null };
}

/** Persist a user's edited title/description/tags for a video. */
export async function saveEditedSuggestion(userId: string, v: VideoSummary, edited: Suggestion): Promise<OptimizePayload> {
  const meta = toMeta(v);
  const current = scoreVideo(meta);
  const projected = projectScore(meta, edited);
  const existing = await prisma.videoScore.findUnique({ where: { userId_videoId: { userId, videoId: v.videoId } } });
  const suggestionJson = existing?.suggestionJson ?? JSON.stringify(edited);
  await prisma.videoScore.upsert({
    where: { userId_videoId: { userId, videoId: v.videoId } },
    create: {
      userId,
      videoId: v.videoId,
      currentScore: current.score,
      projectedScore: projected.score,
      suggestionJson,
      editedJson: JSON.stringify(edited),
      savedAt: new Date(),
    },
    update: {
      projectedScore: projected.score,
      editedJson: JSON.stringify(edited),
      savedAt: new Date(),
    },
  });
  return {
    videoId: v.videoId,
    current,
    suggestion: JSON.parse(suggestionJson) as Suggestion,
    projected,
    edited,
  };
}
