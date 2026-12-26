export type ThreadMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
};

export type ThreadSummary = {
  id: string;
  title: string;
  preview: string;
  updatedAt: string;
};

export type ThreadDetail = {
  id: string;
  title: string;
  messages: ThreadMessage[];
};

export type ThreadRow = {
  id: string;
  title: string;
  updatedAt: Date;
  messages: { content: string; createdAt: Date }[];
};

/** Collapse whitespace and shorten a message so it can sit on one history row. */
export function threadPreview(content: string | null | undefined, max = 90): string {
  const clean = (content ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/**
 * Turn stored threads into history rows. A thread counts as active at its newest
 * message, so reopening an old chat moves it back to the top of the list.
 */
export function toThreadSummaries(rows: ThreadRow[]): ThreadSummary[] {
  const items = rows.map((row) => {
    const last = row.messages[0];
    const activity = last?.createdAt ?? row.updatedAt;
    return {
      activity: activity.getTime(),
      summary: {
        id: row.id,
        title: row.title,
        preview: threadPreview(last?.content),
        updatedAt: activity.toISOString(),
      } satisfies ThreadSummary,
    };
  });

  items.sort((a, b) => b.activity - a.activity);
  return items.map((item) => item.summary);
}

/** Short, stable age label for a thread row. */
export function formatThreadAge(iso: string, now = Date.now()): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, now - time);
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const date = new Date(time);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
