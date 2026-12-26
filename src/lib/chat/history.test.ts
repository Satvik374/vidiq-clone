import { describe, it, expect } from 'vitest';
import { formatThreadAge, threadPreview, toThreadSummaries } from './history';

describe('threadPreview', () => {
  it('collapses whitespace and trims a message', () => {
    expect(threadPreview('  hello\n\n  world\tagain  ')).toBe('hello world again');
  });

  it('returns an empty string for missing content', () => {
    expect(threadPreview(null)).toBe('');
    expect(threadPreview(undefined)).toBe('');
    expect(threadPreview('   ')).toBe('');
  });

  it('shortens long text with an ellipsis', () => {
    const text = 'a'.repeat(120);
    const preview = threadPreview(text, 20);
    expect(preview).toHaveLength(20);
    expect(preview.endsWith('…')).toBe(true);
  });
});

describe('toThreadSummaries', () => {
  const rows = [
    {
      id: 'older',
      title: 'Older chat',
      updatedAt: new Date('2026-12-20T10:00:00.000Z'),
      messages: [{ content: 'old   message', createdAt: new Date('2026-12-21T10:00:00.000Z') }],
    },
    {
      id: 'newer',
      title: 'Newer chat',
      updatedAt: new Date('2026-12-24T10:00:00.000Z'),
      messages: [{ content: 'fresh reply', createdAt: new Date('2026-12-26T08:00:00.000Z') }],
    },
    {
      id: 'empty',
      title: 'Empty chat',
      updatedAt: new Date('2026-12-25T09:00:00.000Z'),
      messages: [],
    },
  ];

  it('sorts by newest message, not by creation time', () => {
    const result = toThreadSummaries(rows);
    expect(result.map((thread) => thread.id)).toEqual(['newer', 'empty', 'older']);
  });

  it('uses the newest message time, a clean preview, and falls back to thread time', () => {
    const result = toThreadSummaries(rows);
    expect(result[0]).toEqual({
      id: 'newer',
      title: 'Newer chat',
      preview: 'fresh reply',
      updatedAt: '2026-12-26T08:00:00.000Z',
    });
    expect(result[1].preview).toBe('');
    expect(result[1].updatedAt).toBe('2026-12-25T09:00:00.000Z');
    expect(result[2].preview).toBe('old message');
  });
});

describe('formatThreadAge', () => {
  const now = new Date('2026-12-26T12:00:00.000Z').getTime();

  it('labels recent times in minutes and hours', () => {
    expect(formatThreadAge('2026-12-26T11:59:40.000Z', now)).toBe('just now');
    expect(formatThreadAge('2026-12-26T11:45:00.000Z', now)).toBe('15m ago');
    expect(formatThreadAge('2026-12-26T09:00:00.000Z', now)).toBe('3h ago');
  });

  it('labels days and older dates', () => {
    expect(formatThreadAge('2026-12-24T12:00:00.000Z', now)).toBe('2d ago');
    expect(formatThreadAge('2026-12-01T12:00:00.000Z', now)).toBe('2026-12-01');
  });

  it('returns an empty string for a bad timestamp and clamps future times', () => {
    expect(formatThreadAge('not-a-date', now)).toBe('');
    expect(formatThreadAge('2026-12-27T12:00:00.000Z', now)).toBe('just now');
  });
});
