'use client';
import { useCallback, useState, useRef, useEffect } from 'react';
import { SparkleIcon } from './icons';
import { ChatHistory } from './ChatHistory';
import type { ThreadDetail, ThreadSummary } from '@/lib/chat/history';

type Msg = { role: 'user' | 'assistant'; content: string };

const SUGGESTIONS = [
  'Give me 5 video ideas for my channel',
  'Write a catchy title for a productivity video',
  'How do I improve my click-through rate?',
  'Suggest tags for a cooking tutorial',
];

const NEW_CHAT_EVENT = 'tubeboost:new-chat';

export function ChatPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const refreshThreads = useCallback(async () => {
    try {
      const res = await fetch('/api/ai/threads');
      if (!res.ok) throw new Error('Could not load chat history.');
      const data = (await res.json()) as { threads?: ThreadSummary[] };
      setThreads(Array.isArray(data.threads) ? data.threads : []);
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : 'Could not load chat history.');
    } finally {
      setThreadsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshThreads();
  }, [refreshThreads]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs]);

  const startNewChat = useCallback(() => {
    if (busy || switching) return;
    setThreadId(null);
    setMsgs([]);
    setInput('');
    setHistoryError(null);
  }, [busy, switching]);

  useEffect(() => {
    const onNewChat = () => startNewChat();
    window.addEventListener(NEW_CHAT_EVENT, onNewChat);
    return () => window.removeEventListener(NEW_CHAT_EVENT, onNewChat);
  }, [startNewChat]);

  async function openThread(id: string) {
    if (busy || switching || id === threadId) return;
    setSwitching(true);
    setHistoryError(null);
    try {
      const res = await fetch(`/api/ai/threads/${encodeURIComponent(id)}`);
      if (res.status === 404) {
        setThreads((list) => list.filter((thread) => thread.id !== id));
        throw new Error('That chat no longer exists.');
      }
      if (!res.ok) throw new Error('Could not open that chat.');
      const data = (await res.json()) as { thread?: ThreadDetail };
      if (!data.thread) throw new Error('Could not open that chat.');
      setThreadId(data.thread.id);
      setMsgs(data.thread.messages.map((message) => ({ role: message.role, content: message.content })));
      setInput('');
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : 'Could not open that chat.');
    } finally {
      setSwitching(false);
    }
  }

  async function deleteThread(id: string) {
    if (busy || switching) return;
    if (typeof window !== 'undefined' && !window.confirm('Delete this chat? This cannot be undone.')) return;
    setHistoryError(null);
    try {
      const res = await fetch(`/api/ai/threads/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.status === 404) {
        setThreads((list) => list.filter((thread) => thread.id !== id));
        if (threadId === id) startNewChat();
        return;
      }
      if (!res.ok) throw new Error('Could not delete that chat.');
      setThreads((list) => list.filter((thread) => thread.id !== id));
      if (threadId === id) {
        setThreadId(null);
        setMsgs([]);
        setInput('');
      }
    } catch (e) {
      setHistoryError(e instanceof Error ? e.message : 'Could not delete that chat.');
    }
  }

  async function send(text?: string) {
    const message = (text ?? input).trim();
    if (!message || busy || switching) return;
    const activeThread = threadId;
    setInput('');
    setBusy(true);
    setHistoryError(null);
    setMsgs((m) => [...m, { role: 'user', content: message }, { role: 'assistant', content: '' }]);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ threadId: activeThread ?? undefined, message }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      const returnedThreadId = res.headers.get('x-thread-id');
      if (returnedThreadId && returnedThreadId !== activeThread) {
        setThreadId(returnedThreadId);
        void refreshThreads();
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const t = dec.decode(value);
        setMsgs((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: 'assistant', content: copy[copy.length - 1].content + t };
          return copy;
        });
      }
    } catch (e) {
      const text2 = e instanceof Error ? e.message : 'Something went wrong.';
      setMsgs((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: 'assistant', content: `⚠️ ${text2}` };
        return copy;
      });
    } finally {
      setBusy(false);
      void refreshThreads();
    }
  }

  const empty = msgs.length === 0;

  return (
    <div className="flex h-screen">
      <ChatHistory
        threads={threads}
        activeId={threadId}
        loading={threadsLoading}
        disabled={busy || switching}
        error={historyError}
        onSelect={(id) => void openThread(id)}
        onDelete={(id) => void deleteThread(id)}
        onNew={startNewChat}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-6 py-8">
            {switching ? (
              <div className="space-y-4 py-6">
                <div className="skeleton h-14 w-2/3 rounded-2xl" />
                <div className="ml-auto skeleton h-20 w-3/4 rounded-2xl" />
                <div className="skeleton h-24 w-4/5 rounded-2xl" />
              </div>
            ) : empty ? (
              <div className="mt-10 animate-fade-in text-center">
                <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-white shadow-lg">
                  <SparkleIcon width={26} height={26} />
                </div>
                <h2 className="text-2xl font-bold tracking-tight text-fg">How can I help you grow?</h2>
                <p className="mt-2 text-sm text-muted">Ask anything about titles, SEO, ideas, or your channel strategy.</p>
                <div className="mx-auto mt-8 grid max-w-xl gap-3 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => send(s)}
                      className="rounded-xl border border-line bg-surface p-4 text-left text-sm text-fg shadow-card transition-all hover:border-brand/40 hover:shadow-cardhover"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {msgs.map((m, i) => (
                  <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {m.role === 'assistant' && (
                      <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-brand to-brand-dark text-white">
                        <SparkleIcon width={16} height={16} />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-brand text-white'
                          : 'border border-line bg-surface text-fg shadow-card'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">
                        {m.content || <span className="inline-flex gap-1"><Dot /><Dot /><Dot /></span>}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-line bg-canvas/80 backdrop-blur-md">
          <div className="mx-auto max-w-3xl px-6 py-4">
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 shadow-card focus-within:border-brand/50">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder="Message TubeBoost…"
                className="max-h-40 flex-1 resize-none bg-transparent px-3 py-2 text-sm text-fg outline-none placeholder:text-muted"
              />
              <button
                onClick={() => send()}
                disabled={busy || switching || !input.trim()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-white transition-colors hover:bg-brand-dark disabled:opacity-40"
                aria-label="Send"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m22 2-7 20-4-9-9-4 20-7z" />
                </svg>
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-muted">Press Enter to send · Shift+Enter for a new line</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Dot() {
  return <span className="inline-block h-1.5 w-1.5 animate-bounce rounded-full bg-muted [animation-delay:0ms] [&:nth-child(2)]:[animation-delay:150ms] [&:nth-child(3)]:[animation-delay:300ms]" />;
}
