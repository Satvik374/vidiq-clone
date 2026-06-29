import type { VideoSummary } from '@/types/domain';

export function findOutliers(videos: VideoSummary[]): VideoSummary[] {
  if (videos.length < 3) return [];
  const sorted = [...videos].map((v) => v.views).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 1;
  return videos.filter((v) => v.views > median * 1.5).sort((a, b) => b.views - a.views);
}
