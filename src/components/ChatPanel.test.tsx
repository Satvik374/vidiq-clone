import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ChatPanel } from './ChatPanel';

const THREADS = [
  { id: 't1', title: 'Old topic', preview: 'first message', updatedAt: '2026-12-26T05:00:00.000Z' },
  { id: 't2', title: 'Second topic', preview: 'other message', updatedAt: '2026-12-25T05:00:00.000Z' },
];

const DETAIL = {
  id: 't1',
  title: 'Old topic',
  messages: [
    { id: 'm1', role: 'user', content: 'saved question', createdAt: '2026-12-26T04:00:00.000Z' },
    { id: 'm2', role: 'assistant', content: 'saved answer', createdAt: '2026-12-26T04:01:00.000Z' },
  ],
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api/ai/threads' && method === 'GET') return json({ threads: THREADS });
    if (url === '/api/ai/threads/t1' && method === 'GET') return json({ thread: DETAIL });
    if (url === '/api/ai/threads/t2' && method === 'DELETE') return json({ ok: true });
    return json({ error: 'Chat not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('ChatPanel history', () => {
  it('lists saved chats with a preview', async () => {
    render(<ChatPanel />);

    expect(await screen.findByText('Old topic')).toBeInTheDocument();
    expect(screen.getByText('Second topic')).toBeInTheDocument();
    expect(screen.getByText('first message')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/ai/threads');
  });

  it('opens a saved chat and shows its messages', async () => {
    render(<ChatPanel />);
    fireEvent.click(await screen.findByText('Old topic'));

    expect(await screen.findByText('saved question')).toBeInTheDocument();
    expect(screen.getByText('saved answer')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/ai/threads/t1');
  });

  it('starts a clean chat from the history column and from the sidebar event', async () => {
    render(<ChatPanel />);
    fireEvent.click(await screen.findByText('Old topic'));
    expect(await screen.findByText('saved answer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^new chat$/i }));
    expect(screen.queryByText('saved answer')).not.toBeInTheDocument();
    expect(screen.getByText('How can I help you grow?')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Old topic'));
    expect(await screen.findByText('saved answer')).toBeInTheDocument();
    window.dispatchEvent(new Event('tubeboost:new-chat'));
    await waitFor(() => expect(screen.queryByText('saved answer')).not.toBeInTheDocument());
    expect(screen.getByText('How can I help you grow?')).toBeInTheDocument();
  });

  it('deletes a chat after confirmation and clears it when active', async () => {
    render(<ChatPanel />);
    fireEvent.click(await screen.findByText('Old topic'));
    expect(await screen.findByText('saved answer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete chat Old topic' }));

    await waitFor(() => expect(screen.queryByText('Old topic')).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith('/api/ai/threads/t1', { method: 'DELETE' });
    expect(screen.queryByText('saved answer')).not.toBeInTheDocument();
    expect(screen.getByText('How can I help you grow?')).toBeInTheDocument();
  });

  it('keeps a chat when deletion is cancelled', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<ChatPanel />);
    const row = (await screen.findByText('Second topic')).closest('div') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Delete chat Second topic' }));

    expect(fetchMock).not.toHaveBeenCalledWith('/api/ai/threads/t2', { method: 'DELETE' });
    expect(screen.getByText('Second topic')).toBeInTheDocument();
  });
});
