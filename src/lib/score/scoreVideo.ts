import type { VideoMetadata, ScoreResult, ScoreBreakdownItem, Suggestion } from '@/types/domain';

const POWER = /\b(\d+|how|why|best|ultimate|secret|fast|easy|stop|never|proven|hours|free)\b/i;
const URL_RE = /https?:\/\/\S+/i;
const CHAPTER_RE = /(^|\n)\s*0?0:00(\s|$)/;
const HASHTAG_RE = /#\w+/;

function clamp(n: number, max: number) {
  return Math.max(0, Math.min(max, n));
}

function titleKeyword(title: string): boolean {
  // crude "keyword present": title has 2+ substantial words (>= 4 letters)
  return title.split(/\s+/).filter((w) => w.replace(/[^a-z]/gi, '').length >= 4).length >= 2;
}

export function scoreVideo(meta: VideoMetadata): ScoreResult {
  const t = meta.title.trim();
  const d = meta.description.trim();
  const items: ScoreBreakdownItem[] = [];

  const tLen = t.length;
  const titleLenPts = tLen >= 30 && tLen <= 70 ? 14 : tLen >= 20 && tLen <= 80 ? 8 : tLen >= 10 ? 3 : 0;
  items.push({ id: 'title-length', label: 'Title length (30–70 chars)', points: titleLenPts, max: 14, ok: titleLenPts >= 14, hint: 'Aim for 30–70 characters.' });

  const kwOk = titleKeyword(t);
  items.push({ id: 'title-keyword', label: 'Descriptive keywords in title', points: kwOk ? 10 : 0, max: 10, ok: kwOk, hint: 'Include your main search terms.' });

  const powerOk = POWER.test(t) && t !== t.toUpperCase();
  items.push({ id: 'title-power', label: 'Hook / number, not ALL-CAPS', points: powerOk ? 6 : 0, max: 6, ok: powerOk, hint: 'Add a number or power word; avoid all caps.' });

  const dLen = d.length;
  const descLenPts = dLen >= 200 ? 16 : dLen >= 100 ? 9 : dLen >= 20 ? 4 : 0;
  items.push({ id: 'description-length', label: 'Description ≥ 200 chars', points: descLenPts, max: 16, ok: descLenPts >= 16, hint: 'Write at least 200 characters.' });

  const linksOk = URL_RE.test(d);
  items.push({ id: 'description-links', label: 'Has links (subscribe/social)', points: linksOk ? 6 : 0, max: 6, ok: linksOk, hint: 'Add a subscribe or social link.' });

  const chOk = CHAPTER_RE.test('\n' + d);
  items.push({ id: 'description-chapters', label: 'Has chapters/timestamps', points: chOk ? 8 : 0, max: 8, ok: chOk, hint: 'Add 00:00 timestamps for chapters.' });

  const hashOk = HASHTAG_RE.test(d);
  items.push({ id: 'description-hashtags', label: 'Has hashtags', points: hashOk ? 4 : 0, max: 4, ok: hashOk, hint: 'Add 2–3 relevant #hashtags.' });

  const n = meta.tags.length;
  const tagPts = n >= 8 && n <= 30 ? 18 : n >= 4 ? 10 : n >= 1 ? 4 : 0;
  items.push({ id: 'tags-count', label: 'Healthy tag count (8–30)', points: tagPts, max: 18, ok: tagPts >= 18, hint: 'Use 8–30 relevant tags.' });

  const thumbPts = meta.hasCustomThumbnail ? 18 : 0;
  items.push({ id: 'thumbnail', label: 'Custom thumbnail', points: thumbPts, max: 18, ok: meta.hasCustomThumbnail, hint: 'Upload a custom thumbnail.' });

  const raw = items.reduce((s, i) => s + i.points, 0);
  return { score: clamp(Math.round(raw), 100), breakdown: items };
}

export function projectScore(meta: VideoMetadata, s: Suggestion): ScoreResult {
  return scoreVideo({ ...meta, title: s.title, description: s.description, tags: s.tags });
}
