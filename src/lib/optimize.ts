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

function toMeta(v: VideoSummary): VideoMetadata {
  return {
    videoId: v.videoId,
    title: v.title,
    description: v.description,
    tags: v.tags,
    hasCustomThumbnail: Boolean(v.thumbnail),
    isShort: v.isShort,
  };
}

export async function optimizeVideo(
  userId: string,
  v: VideoSummary,
  force = false,
): Promise<OptimizeResult & { videoId: string }> {
  const meta = toMeta(v);
  if (!force) {
    const cached = await prisma.videoScore.findUnique({
      where: { userId_videoId: { userId, videoId: v.videoId } },
    });
    if (cached) {
      const suggestion = JSON.parse(cached.suggestionJson) as Suggestion;
      return { videoId: v.videoId, current: scoreVideo(meta), suggestion, projected: projectScore(meta, suggestion) };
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
  return { videoId: v.videoId, current, suggestion, projected };
}
