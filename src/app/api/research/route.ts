import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { aiJson } from '@/lib/ai/client';
import { researchPrompt } from '@/lib/ai/prompts';
import { enforceRateLimit } from '@/lib/rateLimit';

const Body = z.object({ topic: z.string().min(2).max(120) });
const ResearchSchema = z.object({
  keywords: z.array(
    z.object({
      phrase: z.string(),
      interest: z.enum(['low', 'medium', 'high']),
      competition: z.enum(['low', 'medium', 'high']),
    }),
  ),
  titleIdeas: z.array(z.string()),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const limited = enforceRateLimit(user.id, 'aiResearch');
  if (limited) return limited;
  const p = Body.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: 'Enter a topic (2–120 chars).' }, { status: 400 });
  try {
    return NextResponse.json(await aiJson(researchPrompt(p.data.topic), ResearchSchema));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
