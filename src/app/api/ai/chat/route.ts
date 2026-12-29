import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';
import { aiChatStream, AiError, type ChatMsg } from '@/lib/ai/client';
import { chatSystemPrompt } from '@/lib/ai/prompts';
import { loadChannelContext } from '@/lib/youtube/context';
import { enforceRateLimit } from '@/lib/rateLimit';

const Body = z.object({ threadId: z.string().optional(), message: z.string().min(1).max(4000) });

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = enforceRateLimit(user.id, 'aiChat');
  if (limited) return limited;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  const { message } = parsed.data;

  let threadId = parsed.data.threadId;
  if (threadId) {
    // A thread id comes from the client, so it must belong to the signed-in user.
    const owned = await prisma.chatThread.findFirst({ where: { id: threadId, userId: user.id }, select: { id: true } });
    if (!owned) return NextResponse.json({ error: 'Thread not found' }, { status: 404 });
  } else {
    const thread = await prisma.chatThread.create({ data: { userId: user.id, title: message.slice(0, 40) } });
    threadId = thread.id;
  }
  const history = await prisma.chatMessage.findMany({ where: { threadId }, orderBy: { createdAt: 'asc' }, take: 20 });
  await prisma.chatMessage.create({ data: { threadId, role: 'user', content: message } });

  const channel = await loadChannelContext(user.id);
  const messages: ChatMsg[] = [
    chatSystemPrompt(channel),
    ...history.map((m) => ({ role: m.role as ChatMsg['role'], content: m.content })),
    { role: 'user', content: message },
  ];

  let upstream: ReadableStream<Uint8Array>;
  try {
    upstream = await aiChatStream(messages);
  } catch (e) {
    const msg = e instanceof AiError ? e.message : 'AI request failed.';
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const finalThreadId = threadId;
  let full = '';
  const tee = new TransformStream({
    transform(chunk, controller) {
      full += new TextDecoder().decode(chunk);
      controller.enqueue(chunk);
    },
    async flush() {
      await prisma.chatMessage.create({ data: { threadId: finalThreadId, role: 'assistant', content: full } });
    },
  });
  return new Response(upstream.pipeThrough(tee), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'x-thread-id': finalThreadId },
  });
}
