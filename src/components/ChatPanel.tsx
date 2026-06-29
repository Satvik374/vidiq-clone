'use client';
import { useState, useRef } from 'react';

type Msg = { role: 'user' | 'assistant'; content: string };

export function ChatPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const threadId = useRef<string | undefined>(undefined);

  async function send() {
    const message = input.trim();
    if (!message || busy) return;
    setInput('');
    setBusy(true);
    setMsgs((m) => [...m, { role: 'user', content: message }, { role: 'assistant', content: '' }]);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ threadId: threadId.current, message }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      threadId.current = res.headers.get('x-thread-id') ?? threadId.current;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = dec.decode(value);
        setMsgs((m) => {
          const copy = [...m];
          copy[copy.length - 1] = { role: 'assistant', content: copy[copy.length - 1].content + text };
          return copy;
        });
      }
    } catch (e) {
      const text = e instanceof Error ? e.message : 'Something went wrong.';
      setMsgs((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: 'assistant', content: `⚠️ ${text}` };
        return copy;
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col p-6">
      <div className="flex-1 space-y-4 overflow-y-auto">
        {msgs.length === 0 && (
          <p className="mt-20 text-center text-slate-400">Ask anything about growing your channel.</p>
        )}
        {msgs.map((m, i) => (
          <div
            key={i}
            className={`rounded-2xl px-4 py-3 ${m.role === 'user' ? 'ml-auto max-w-[80%] bg-brand text-white' : 'max-w-[80%] bg-white shadow-sm'}`}
          >
            <p className="whitespace-pre-wrap text-sm">{m.content || '…'}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Message TubeBoost…"
          className="flex-1 rounded-xl border px-4 py-3 outline-none focus:border-brand"
        />
        <button
          onClick={send}
          disabled={busy}
          className="rounded-xl bg-brand px-5 font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </div>
    </div>
  );
}
