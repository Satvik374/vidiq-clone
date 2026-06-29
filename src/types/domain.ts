export interface VideoMetadata {
  videoId: string;
  title: string;
  description: string;
  tags: string[];
  hasCustomThumbnail: boolean;
  isShort: boolean;
}
export interface ScoreBreakdownItem {
  id: string;
  label: string;
  points: number;
  max: number;
  ok: boolean;
  hint: string;
}
export interface ScoreResult {
  score: number;
  breakdown: ScoreBreakdownItem[];
}
export interface Suggestion {
  title: string;
  description: string;
  tags: string[];
  reasoning: string;
}
export interface OptimizeResult {
  current: ScoreResult;
  suggestion: Suggestion;
  projected: ScoreResult;
}
export interface VideoSummary {
  videoId: string;
  title: string;
  description: string;
  tags: string[];
  thumbnail: string;
  views: number;
  publishedAt: string;
  isShort: boolean;
}
export interface ChannelSummary {
  channelId: string;
  title: string;
  thumbnail: string;
  subscribers: number;
  views: number;
  videoCount: number;
}
