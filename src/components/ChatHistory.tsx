'use client';
import { PlusIcon, TrashIcon } from './icons';
import { formatThreadAge, type ThreadSummary } from '@/lib/chat/history';

type Props = {
  threads: ThreadSummary[];
  activeId: string | null;
  loading: boolean;
  disabled: boolean;
  error: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
};

export function ChatHistory({ threads, activeId, loading, disabled, error, onSelect, onDelete, onNew }: Props) {
  return (
    <aside className="flex h-full w-56 shrink-0 flex-col border-r border-line bg-surface/60 sm:w-64">
      <div className="space-y-3 border-b border-line p-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Chat history</span>
          {threads.length > 0 && <span className="text-[11px] text-muted">{threads.length}</span>}
        </div>
        <button
          type="button"
          onClick={onNew}
          disabled={disabled}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-fg shadow-card transition-colors hover:border-brand/40 hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PlusIcon width={15} height={15} />
          New chat
        </button>
      </div>

      {error && (
        <p className="mx-3 mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
          {error}
        </p>
      )}

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {loading && threads.length === 0 ? (
          <div className="space-y-2 p-1">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton h-16 rounded-lg" />
            ))}
          </div>
        ) : threads.length === 0 ? (
          <div className="px-2 py-6 text-center">
            <p className="text-sm font-medium text-fg">No saved chats yet</p>
            <p className="mt-1 text-xs text-muted">Ask a question to start a thread. It will stay here for later.</p>
          </div>
        ) : (
          threads.map((thread) => {
            const active = thread.id === activeId;
            return (
              <div
                key={thread.id}
                className={`group flex items-start gap-1 rounded-lg border p-2.5 transition-colors ${
                  active
                    ? 'border-line bg-surface shadow-card'
                    : 'border-transparent hover:bg-surface2'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(thread.id)}
                  disabled={disabled}
                  className="min-w-0 flex-1 text-left disabled:cursor-not-allowed"
                  title={thread.title}
                >
                  <span className={`block truncate text-sm font-medium ${active ? 'text-brand' : 'text-fg'}`}>
                    {thread.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {thread.preview || 'No messages yet'}
                  </span>
                  <span className="mt-1 block text-[11px] text-muted">{formatThreadAge(thread.updatedAt)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(thread.id)}
                  disabled={disabled}
                  aria-label={`Delete chat ${thread.title}`}
                  title="Delete chat"
                  className="rounded-md p-1.5 text-muted opacity-60 transition-colors hover:bg-red-500/10 hover:text-red-500 disabled:cursor-not-allowed sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                >
                  <TrashIcon width={14} height={14} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
