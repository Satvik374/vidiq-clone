import type { ZodType } from 'zod';
import { getEnv } from '@/lib/env';

export type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };
export class AiError extends Error {}

function endpoint() {
  const e = getEnv();
  return { url: `${e.aiBaseUrl.replace(/\/$/, '')}/chat/completions`, key: e.aiApiKey, model: e.aiModelId };
}

export async function aiChatStream(messages: ChatMsg[], signal?: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const { url, key, model } = endpoint();
  const res = await fetch(url, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages, stream: true, temperature: 0.7 }),
  });
  if (!res.ok || !res.body) throw new AiError(`AI request failed (${res.status}). Check AI_BASE_URL/AI_API_KEY/AI_MODEL_ID.`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buf = '';
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) { controller.close(); return; }
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop() ?? '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const data = t.slice(5).trim();
        if (data === '[DONE]') { controller.close(); return; }
        try {
          const delta = JSON.parse(data)?.choices?.[0]?.delta?.content;
          if (delta) controller.enqueue(encoder.encode(delta));
        } catch { /* ignore keep-alives */ }
      }
    },
    cancel() { reader.cancel(); },
  });
}

function extractJson(content: string): string {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : content;
  const start = body.indexOf('{'); const end = body.lastIndexOf('}');
  return start >= 0 && end > start ? body.slice(start, end + 1) : body.trim();
}

async function completeOnce(messages: ChatMsg[]): Promise<string> {
  const { url, key, model } = endpoint();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages, temperature: 0.5 }),
  });
  if (!res.ok) throw new AiError(`AI request failed (${res.status}).`);
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? '';
}

export async function aiJson<T>(messages: ChatMsg[], schema: ZodType<T>): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const msgs = attempt === 0 ? messages
      : [...messages, { role: 'system' as const, content: 'Your last reply was not valid JSON. Reply with ONLY the JSON object, no prose, no code fences.' }];
    const content = await completeOnce(msgs);
    const parsed = schema.safeParse(safeParseJson(extractJson(content)));
    if (parsed.success) return parsed.data;
  }
  throw new AiError('AI did not return valid structured output after a retry.');
}

function safeParseJson(s: string): unknown { try { return JSON.parse(s); } catch { return null; } }
