import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';
import { aiJson, AiError } from './client';

const env = {
  GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b',
  GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
  AI_BASE_URL: 'http://ai.test/v1', AI_API_KEY: 'k', AI_MODEL_ID: 'm',
  APP_SECRET: 'x'.repeat(32), DATABASE_URL: 'file:./dev.db',
};
beforeEach(() => { Object.assign(process.env, env); vi.restoreAllMocks(); });

function jsonResponse(content: string) {
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
}

describe('aiJson', () => {
  it('parses valid JSON content', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse('{"a":1}')));
    const out = await aiJson([{ role: 'user', content: 'hi' }], z.object({ a: z.number() }));
    expect(out.a).toBe(1);
  });
  it('strips ```json fences then parses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse('```json\n{"a":2}\n```')));
    const out = await aiJson([{ role: 'user', content: 'hi' }], z.object({ a: z.number() }));
    expect(out.a).toBe(2);
  });
  it('retries once then throws AiError on persistent bad output', async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse('not json')));
    vi.stubGlobal('fetch', f);
    await expect(aiJson([{ role: 'user', content: 'hi' }], z.object({ a: z.number() }))).rejects.toBeInstanceOf(AiError);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
