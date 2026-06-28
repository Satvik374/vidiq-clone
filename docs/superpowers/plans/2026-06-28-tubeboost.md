# TubeBoost Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a VidIQ-style web app where YouTubers sign in with Google (read-only), connect their channel, and use an owner-provided OpenAI-compatible AI to optimize Shorts and long videos across five tabs (New Chat, Feed, Optimize, Research, Competitors).

**Architecture:** One Next.js 14 (App Router) full-stack app. Server route handlers own all secrets and proxy Google OAuth, the YouTube Data/Analytics APIs (with the user's OAuth token), and the owner's AI endpoint. A deterministic, test-first `scoreVideo` rubric powers Feed + Optimize so score deltas are recomputed, never model-claimed. Prisma + SQLite persists users, encrypted refresh tokens, chat threads, cached scores, and competitors.

**Tech Stack:** Next.js 14, React 18, TypeScript, Tailwind CSS 3, Prisma 5 + SQLite, zod 3, google-auth-library 9, Node crypto (AES-256-GCM + HMAC), Vitest 1.

## Global Constraints

- Runtime: Node.js 18+ (uses global `fetch`, `ReadableStream`, `crypto.webcrypto`/`node:crypto`).
- Next.js 14 App Router; all server secrets used only in route handlers / server modules — never imported into client components.
- Every file < 500 lines; one responsibility per file. No app code at repo root.
- YouTube access is READ-ONLY: scopes `openid email profile https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly`. No write-back.
- AI is OpenAI-compatible Chat Completions, owner-set via env (`AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL_ID`). Key is server-only.
- Validate all external input at API boundaries with zod.
- NEVER commit secrets: `.env.local` and `*.db` are gitignored (already in place).
- TDD for pure logic (scorer, crypto, AI client, YouTube parsers, session). Commit after each green task.
- Redirect URI (register in Google Console): `http://localhost:3000/api/auth/google/callback`; JS origin `http://localhost:3000`.

---

## Shared types (created in Task 5/6/7, referenced everywhere)

```ts
// src/types/domain.ts  (created in Task 5, extended in 6/7)
export interface VideoMetadata {
  videoId: string;
  title: string;
  description: string;
  tags: string[];
  hasCustomThumbnail: boolean;
  isShort: boolean;
}
export interface ScoreBreakdownItem {
  id: string; label: string; points: number; max: number; ok: boolean; hint: string;
}
export interface ScoreResult { score: number; breakdown: ScoreBreakdownItem[]; }
export interface Suggestion { title: string; description: string; tags: string[]; reasoning: string; }
export interface OptimizeResult { current: ScoreResult; suggestion: Suggestion; projected: ScoreResult; }
export interface VideoSummary {
  videoId: string; title: string; description: string; tags: string[];
  thumbnail: string; views: number; publishedAt: string; isShort: boolean;
}
export interface ChannelSummary {
  channelId: string; title: string; thumbnail: string;
  subscribers: number; views: number; videoCount: number;
}
```

---

## Phase 0 — Scaffold & configuration

### Task 1: Initialize the Next.js app

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `tailwind.config.ts`, `postcss.config.mjs`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
- Create: `vitest.config.ts`

**Interfaces:**
- Produces: a runnable Next.js dev server on `http://localhost:3000`; `npm test` wired to Vitest.

- [ ] **Step 1: Scaffold deterministically (non-interactive) and install deps**

```bash
npx create-next-app@14 . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --no-turbopack --use-npm --yes
npm install zod google-auth-library @prisma/client
npm install -D prisma vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom
```

- [ ] **Step 2: Add Vitest config**

```ts
// vitest.config.ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', globals: true, setupFiles: [] },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
});
```

- [ ] **Step 3: Add test script to package.json**

In `package.json` `"scripts"`, add: `"test": "vitest run"`, `"test:watch": "vitest"`.

- [ ] **Step 4: Replace the home page with a redirect stub**

```tsx
// src/app/page.tsx
import { redirect } from 'next/navigation';
export default function Home() { redirect('/feed'); }
```

- [ ] **Step 5: Verify dev server boots**

Run: `npm run dev` then open `http://localhost:3000`.
Expected: server starts with no errors (page will 404 on `/feed` until Task 11 — that's fine). Stop the server.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "chore: scaffold Next.js app with Tailwind + Vitest"
```

---

### Task 2: Environment config module (zod-validated)

**Files:**
- Create: `src/lib/env.ts`, `.env.example`
- Test: `src/lib/env.test.ts`

**Interfaces:**
- Produces: `getEnv(): Env` (throws a clear error listing missing keys); `Env` type with `googleClientId, googleClientSecret, googleRedirectUri, aiBaseUrl, aiApiKey, aiModelId, appSecret, databaseUrl`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/env.test.ts
import { describe, it, expect } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  const ok = {
    GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b',
    GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    AI_BASE_URL: 'http://x/v1', AI_API_KEY: 'k', AI_MODEL_ID: 'm',
    APP_SECRET: 'x'.repeat(32), DATABASE_URL: 'file:./dev.db',
  };
  it('parses a complete env', () => {
    expect(parseEnv(ok).aiModelId).toBe('m');
  });
  it('throws listing every missing key', () => {
    expect(() => parseEnv({})).toThrowError(/GOOGLE_CLIENT_ID/);
  });
  it('rejects a too-short APP_SECRET', () => {
    expect(() => parseEnv({ ...ok, APP_SECRET: 'short' })).toThrowError(/APP_SECRET/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/env.test.ts`
Expected: FAIL ("parseEnv is not a function").

- [ ] **Step 3: Implement**

```ts
// src/lib/env.ts
import { z } from 'zod';

const schema = z.object({
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  GOOGLE_REDIRECT_URI: z.string().url(),
  AI_BASE_URL: z.string().url(),
  AI_API_KEY: z.string().min(1),
  AI_MODEL_ID: z.string().min(1),
  APP_SECRET: z.string().min(32, 'APP_SECRET must be at least 32 chars'),
  DATABASE_URL: z.string().min(1),
});

export interface Env {
  googleClientId: string; googleClientSecret: string; googleRedirectUri: string;
  aiBaseUrl: string; aiApiKey: string; aiModelId: string;
  appSecret: string; databaseUrl: string;
}

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const keys = r.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Invalid/missing environment variables: ${keys}`);
  }
  const e = r.data;
  return {
    googleClientId: e.GOOGLE_CLIENT_ID, googleClientSecret: e.GOOGLE_CLIENT_SECRET,
    googleRedirectUri: e.GOOGLE_REDIRECT_URI, aiBaseUrl: e.AI_BASE_URL,
    aiApiKey: e.AI_API_KEY, aiModelId: e.AI_MODEL_ID,
    appSecret: e.APP_SECRET, databaseUrl: e.DATABASE_URL,
  };
}

let cached: Env | null = null;
export function getEnv(): Env { return (cached ??= parseEnv(process.env)); }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/env.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Write `.env.example`**

```
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
AI_BASE_URL=https://your-endpoint/v1
AI_API_KEY=
AI_MODEL_ID=
APP_SECRET=replace-with-32+-random-bytes
DATABASE_URL=file:./dev.db
```

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: add zod-validated env config + .env.example"
```

---

### Task 3: Prisma schema, client, and migration

**Files:**
- Create: `prisma/schema.prisma`, `src/lib/db.ts`
- Modify: `package.json` (add `postinstall`/`db` scripts)

**Interfaces:**
- Produces: `prisma` client singleton exported from `src/lib/db.ts`; tables `User, OAuthToken, ChatThread, ChatMessage, VideoScore, Competitor`.

- [ ] **Step 1: Write the schema**

```prisma
// prisma/schema.prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "sqlite"; url = env("DATABASE_URL") }

model User {
  id        String   @id @default(cuid())
  googleId  String   @unique
  email     String
  name      String?
  image     String?
  channelId String?
  createdAt DateTime @default(now())
  token     OAuthToken?
  threads   ChatThread[]
  scores    VideoScore[]
  competitors Competitor[]
}
model OAuthToken {
  id                    String   @id @default(cuid())
  userId                String   @unique
  user                  User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  encryptedRefreshToken String
  scope                 String
  accessTokenExpiry     DateTime?
}
model ChatThread {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  title     String   @default("New chat")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  messages  ChatMessage[]
}
model ChatMessage {
  id        String   @id @default(cuid())
  threadId  String
  thread    ChatThread @relation(fields: [threadId], references: [id], onDelete: Cascade)
  role      String   // 'user' | 'assistant' | 'system'
  content   String
  createdAt DateTime @default(now())
}
model VideoScore {
  id             String   @id @default(cuid())
  userId         String
  user           User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  videoId        String
  currentScore   Int
  projectedScore Int
  suggestionJson String
  cachedAt       DateTime @default(now())
  @@unique([userId, videoId])
}
model Competitor {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  channelId String
  title     String
  thumbnail String?
  addedAt   DateTime @default(now())
  @@unique([userId, channelId])
}
```

- [ ] **Step 2: Create the client singleton**

```ts
// src/lib/db.ts
import { PrismaClient } from '@prisma/client';
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') g.prisma = prisma;
```

- [ ] **Step 3: Generate client + run first migration**

```bash
echo 'DATABASE_URL=file:./dev.db' > .env   # prisma CLI reads .env
npx prisma migrate dev --name init
```
Expected: `prisma/migrations/*/migration.sql` created; `dev.db` created; client generated.

- [ ] **Step 4: Verify the schema applied**

Run: `npx prisma validate`
Expected: "The schema is valid".

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: add Prisma schema, client singleton, initial migration"
```

---

## Phase 1 — Core logic (test-first)

### Task 4: Crypto module (AES-256-GCM + HMAC signing)

**Files:**
- Create: `src/lib/auth/crypto.ts`
- Test: `src/lib/auth/crypto.test.ts`

**Interfaces:**
- Produces: `encryptSecret(plain: string, appSecret: string): string` and `decryptSecret(payload: string, appSecret: string): string` (round-trip); `sign(value, appSecret): string`, `verify(signed, appSecret): string | null`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/auth/crypto.test.ts
import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret, sign, verify } from './crypto';
const KEY = 'x'.repeat(32);

describe('crypto', () => {
  it('round-trips encryption', () => {
    const c = encryptSecret('refresh-token-123', KEY);
    expect(c).not.toContain('refresh-token-123');
    expect(decryptSecret(c, KEY)).toBe('refresh-token-123');
  });
  it('fails to decrypt with a different key', () => {
    const c = encryptSecret('secret', KEY);
    expect(() => decryptSecret(c, 'y'.repeat(32))).toThrow();
  });
  it('signs and verifies, rejecting tampering', () => {
    const s = sign('user-1', KEY);
    expect(verify(s, KEY)).toBe('user-1');
    expect(verify(s + 'x', KEY)).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/auth/crypto.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

```ts
// src/lib/auth/crypto.ts
import { createCipheriv, createDecipheriv, createHmac, randomBytes, createHash, timingSafeEqual } from 'node:crypto';

function keyFrom(appSecret: string): Buffer {
  return createHash('sha256').update(appSecret).digest(); // 32 bytes
}

export function encryptSecret(plain: string, appSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(appSecret), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('base64url'), tag.toString('base64url'), enc.toString('base64url')].join('.');
}

export function decryptSecret(payload: string, appSecret: string): string {
  const [iv, tag, enc] = payload.split('.');
  const decipher = createDecipheriv('aes-256-gcm', keyFrom(appSecret), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(enc, 'base64url')), decipher.final()]).toString('utf8');
}

export function sign(value: string, appSecret: string): string {
  const mac = createHmac('sha256', appSecret).update(value).digest('base64url');
  return `${Buffer.from(value).toString('base64url')}.${mac}`;
}

export function verify(signed: string, appSecret: string): string | null {
  const [b64, mac] = signed.split('.');
  if (!b64 || !mac) return null;
  const value = Buffer.from(b64, 'base64url').toString('utf8');
  const expected = createHmac('sha256', appSecret).update(value).digest('base64url');
  const a = Buffer.from(mac), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return value;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/auth/crypto.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: AES-256-GCM secret encryption + HMAC cookie signing"
```

---

### Task 5: Optimization score engine (the core)

**Files:**
- Create: `src/types/domain.ts` (the shared types block above), `src/lib/score/scoreVideo.ts`
- Test: `src/lib/score/scoreVideo.test.ts`

**Interfaces:**
- Consumes: `VideoMetadata` from `src/types/domain.ts`.
- Produces: `scoreVideo(meta: VideoMetadata): ScoreResult` — deterministic, total max 100. Breakdown ids: `title-length, title-keyword, title-power, description-length, description-links, description-chapters, description-hashtags, tags-count, thumbnail`. Helper `export function projectScore(meta: VideoMetadata, s: Suggestion): ScoreResult`.

- [ ] **Step 1: Create the shared types file**

Create `src/types/domain.ts` with the "Shared types" block from the top of this plan.

- [ ] **Step 2: Write the failing tests**

```ts
// src/lib/score/scoreVideo.test.ts
import { describe, it, expect } from 'vitest';
import { scoreVideo, projectScore } from './scoreVideo';
import type { VideoMetadata } from '@/types/domain';

const weak: VideoMetadata = {
  videoId: 'v1', title: 'vid', description: '', tags: [],
  hasCustomThumbnail: false, isShort: false,
};
const strong: VideoMetadata = {
  videoId: 'v2',
  title: 'How to Edit Faster: 7 Premiere Pro Tips That Save Hours',
  description:
    'Learn premiere pro editing fast.\nIn this video we cover 7 tips.\n' +
    'Subscribe https://youtube.com\n00:00 Intro\n01:00 Tip 1\n#editing #premiere',
  tags: Array.from({ length: 12 }, (_, i) => `tag${i}`),
  hasCustomThumbnail: true, isShort: false,
};

describe('scoreVideo', () => {
  it('scores a weak video low and a strong video high', () => {
    expect(scoreVideo(weak).score).toBeLessThan(35);
    expect(scoreVideo(strong).score).toBeGreaterThan(80);
  });
  it('caps at 0..100 and breakdown points never exceed max', () => {
    const r = scoreVideo(strong);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    for (const b of r.breakdown) expect(b.points).toBeLessThanOrEqual(b.max);
  });
  it('is deterministic', () => {
    expect(scoreVideo(strong)).toEqual(scoreVideo(strong));
  });
  it('flags missing title keyword as not ok', () => {
    const item = scoreVideo(weak).breakdown.find((b) => b.id === 'title-length');
    expect(item?.ok).toBe(false);
  });
});

describe('projectScore', () => {
  it('improves the score when the suggestion is better', () => {
    const before = scoreVideo(weak).score;
    const after = projectScore(weak, {
      title: 'How to Edit Faster: 7 Premiere Pro Tips That Save Hours',
      description: strong.description, tags: strong.tags, reasoning: 'x',
    }).score;
    expect(after).toBeGreaterThan(before);
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run src/lib/score/scoreVideo.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 4: Implement the scorer**

```ts
// src/lib/score/scoreVideo.ts
import type { VideoMetadata, ScoreResult, ScoreBreakdownItem, Suggestion } from '@/types/domain';

const POWER = /\b(\d+|how|why|best|ultimate|secret|fast|easy|stop|never|proven|hours|free)\b/i;
const URL_RE = /https?:\/\/\S+/i;
const CHAPTER_RE = /(^|\n)\s*0?0:00(\s|$)/;
const HASHTAG_RE = /#\w+/;

function clamp(n: number, max: number) { return Math.max(0, Math.min(max, n)); }

function titleKeyword(title: string): boolean {
  // crude "keyword present": title has a 3+ word noun-ish phrase (>= 4 chars words)
  return title.split(/\s+/).filter((w) => w.replace(/[^a-z]/gi, '').length >= 4).length >= 2;
}

export function scoreVideo(meta: VideoMetadata): ScoreResult {
  const t = meta.title.trim();
  const d = meta.description.trim();
  const items: ScoreBreakdownItem[] = [];

  const tLen = t.length;
  const titleLenPts = tLen >= 30 && tLen <= 70 ? 14 : tLen >= 20 && tLen <= 80 ? 8 : tLen >= 10 ? 3 : 0;
  items.push({ id: 'title-length', label: 'Title length (30–70 chars)', points: titleLenPts, max: 14, ok: titleLenPts >= 14, hint: 'Aim for 30–70 characters.' });

  const kwOk = titleKeyword(t);
  items.push({ id: 'title-keyword', label: 'Descriptive keywords in title', points: kwOk ? 10 : 0, max: 10, ok: kwOk, hint: 'Include your main search terms.' });

  const powerOk = POWER.test(t) && t !== t.toUpperCase();
  items.push({ id: 'title-power', label: 'Hook / number, not ALL-CAPS', points: powerOk ? 6 : 0, max: 6, ok: powerOk, hint: 'Add a number or power word; avoid all caps.' });

  const dLen = d.length;
  const descLenPts = dLen >= 200 ? 16 : dLen >= 100 ? 9 : dLen >= 20 ? 4 : 0;
  items.push({ id: 'description-length', label: 'Description ≥ 200 chars', points: descLenPts, max: 16, ok: descLenPts >= 16, hint: 'Write at least 200 characters.' });

  const linksOk = URL_RE.test(d);
  items.push({ id: 'description-links', label: 'Has links (subscribe/social)', points: linksOk ? 6 : 0, max: 6, ok: linksOk, hint: 'Add a subscribe or social link.' });

  const chOk = CHAPTER_RE.test('\n' + d);
  items.push({ id: 'description-chapters', label: 'Has chapters/timestamps', points: chOk ? 8 : 0, max: 8, ok: chOk, hint: 'Add 00:00 timestamps for chapters.' });

  const hashOk = HASHTAG_RE.test(d);
  items.push({ id: 'description-hashtags', label: 'Has hashtags', points: hashOk ? 4 : 0, max: 4, ok: hashOk, hint: 'Add 2–3 relevant #hashtags.' });

  const n = meta.tags.length;
  const tagPts = n >= 8 && n <= 30 ? 18 : n >= 4 ? 10 : n >= 1 ? 4 : 0;
  items.push({ id: 'tags-count', label: 'Healthy tag count (8–30)', points: tagPts, max: 18, ok: tagPts >= 18, hint: 'Use 8–30 relevant tags.' });

  const thumbPts = meta.hasCustomThumbnail ? 18 : 0;
  items.push({ id: 'thumbnail', label: 'Custom thumbnail', points: thumbPts, max: 18, ok: meta.hasCustomThumbnail, hint: 'Upload a custom thumbnail.' });

  const raw = items.reduce((s, i) => s + i.points, 0);
  return { score: clamp(Math.round(raw), 100), breakdown: items };
}

export function projectScore(meta: VideoMetadata, s: Suggestion): ScoreResult {
  return scoreVideo({ ...meta, title: s.title, description: s.description, tags: s.tags });
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/lib/score/scoreVideo.test.ts`
Expected: PASS (5 tests). If `strong` doesn't exceed 80, the test reveals it — tune weights, don't fake.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: deterministic optimization score engine + projection"
```

---

### Task 6: AI client (OpenAI-compatible: streaming chat + structured JSON)

**Files:**
- Create: `src/lib/ai/client.ts`, `src/lib/ai/prompts.ts`
- Test: `src/lib/ai/client.test.ts`

**Interfaces:**
- Consumes: `getEnv()`; zod schemas from callers.
- Produces:
  - `aiChatStream(messages: ChatMsg[], signal?: AbortSignal): Promise<ReadableStream<Uint8Array>>` — relays OpenAI SSE token deltas as plain UTF-8 text chunks.
  - `aiJson<T>(messages: ChatMsg[], schema: ZodSchema<T>): Promise<T>` — non-streaming; one repair retry on parse/validation failure; throws `AiError` after.
  - `type ChatMsg = { role: 'system'|'user'|'assistant'; content: string }`.
  - `class AiError extends Error`.
- Prompts: `optimizePrompt(meta)`, `researchPrompt(topic)`, `chatSystemPrompt(channel?)` in `prompts.ts`.

- [ ] **Step 1: Write the failing tests (fetch mocked)**

```ts
// src/lib/ai/client.test.ts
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
    const f = vi.fn().mockResolvedValue(jsonResponse('not json'));
    vi.stubGlobal('fetch', f);
    await expect(aiJson([{ role: 'user', content: 'hi' }], z.object({ a: z.number() }))).rejects.toBeInstanceOf(AiError);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/ai/client.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the client**

```ts
// src/lib/ai/client.ts
import type { ZodSchema } from 'zod';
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

export async function aiJson<T>(messages: ChatMsg[], schema: ZodSchema<T>): Promise<T> {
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
```

- [ ] **Step 4: Write prompts**

```ts
// src/lib/ai/prompts.ts
import type { VideoMetadata, ChannelSummary } from '@/types/domain';
import type { ChatMsg } from './client';

export function chatSystemPrompt(channel?: ChannelSummary): ChatMsg {
  const ctx = channel ? `The user's channel is "${channel.title}" with ${channel.subscribers} subscribers and ${channel.videoCount} videos.` : 'The user has not connected a channel yet.';
  return { role: 'system', content: `You are TubeBoost, an expert YouTube growth and SEO coach. ${ctx} Be concise, specific, and actionable.` };
}

export function optimizePrompt(meta: VideoMetadata): ChatMsg[] {
  return [
    { role: 'system', content: 'You optimize YouTube metadata for search and click-through. Reply ONLY with JSON: {"title": string (<=70 chars), "description": string (>=200 chars, include 00:00 chapters, a link, and 2-3 #hashtags), "tags": string[] (8-20), "reasoning": string}.' },
    { role: 'user', content: `Optimize this ${meta.isShort ? 'Short' : 'video'}.\nTITLE: ${meta.title}\nDESCRIPTION: ${meta.description}\nTAGS: ${meta.tags.join(', ')}` },
  ];
}

export function researchPrompt(topic: string): ChatMsg[] {
  return [
    { role: 'system', content: 'You are a YouTube keyword researcher. Reply ONLY with JSON: {"keywords": [{"phrase": string, "interest": "low"|"medium"|"high", "competition": "low"|"medium"|"high"}], "titleIdeas": string[] }. Provide 8-12 keywords and 6 titleIdeas.' },
    { role: 'user', content: `Topic: ${topic}` },
  ];
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/lib/ai/client.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: OpenAI-compatible AI client (streaming + structured JSON) and prompts"
```

---

### Task 7: YouTube API client (Data + Analytics, with response parsers)

**Files:**
- Create: `src/lib/youtube/data.ts`, `src/lib/youtube/analytics.ts`, `src/lib/youtube/parse.ts`
- Test: `src/lib/youtube/parse.test.ts`

**Interfaces:**
- Produces (pure, tested):
  - `parseVideoItem(item): VideoSummary` and `parseChannelItem(item): ChannelSummary` in `parse.ts`.
  - `isShortByDuration(iso8601: string): boolean` (<= 60s → short).
- Produces (network, thin):
  - `data.ts`: `getMyChannel(token), listMyUploads(token, max), getVideosByIds(token, ids), searchVideos(token, q, max), getChannelByQuery(token, handleOrUrl)`.
  - `analytics.ts`: `getBasicAnalytics(token, channelId)` → `{ views28d: number; subscribersGained28d: number }` (best-effort; returns zeros on 403).

- [ ] **Step 1: Write the failing tests for parsers**

```ts
// src/lib/youtube/parse.test.ts
import { describe, it, expect } from 'vitest';
import { parseVideoItem, parseChannelItem, isShortByDuration } from './parse';

describe('isShortByDuration', () => {
  it('treats <=60s as short', () => {
    expect(isShortByDuration('PT45S')).toBe(true);
    expect(isShortByDuration('PT1M5S')).toBe(false);
    expect(isShortByDuration('PT1H2M')).toBe(false);
  });
});

describe('parseVideoItem', () => {
  it('maps a videos.list item to VideoSummary', () => {
    const item = {
      id: 'abc',
      snippet: { title: 'T', description: 'D', tags: ['a', 'b'],
        thumbnails: { medium: { url: 'http://thumb' } }, publishedAt: '2024-01-01T00:00:00Z' },
      contentDetails: { duration: 'PT30S' },
      statistics: { viewCount: '1234' },
    };
    const v = parseVideoItem(item);
    expect(v).toMatchObject({ videoId: 'abc', title: 'T', tags: ['a', 'b'], views: 1234, isShort: true, thumbnail: 'http://thumb' });
  });
});

describe('parseChannelItem', () => {
  it('maps a channels.list item to ChannelSummary', () => {
    const item = { id: 'c1', snippet: { title: 'Chan', thumbnails: { default: { url: 'http://t' } } },
      statistics: { subscriberCount: '100', viewCount: '5000', videoCount: '42' } };
    expect(parseChannelItem(item)).toEqual({ channelId: 'c1', title: 'Chan', thumbnail: 'http://t', subscribers: 100, views: 5000, videoCount: 42 });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/youtube/parse.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement parsers**

```ts
// src/lib/youtube/parse.ts
import type { VideoSummary, ChannelSummary } from '@/types/domain';

export function isShortByDuration(iso: string): boolean {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return false;
  const secs = (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0));
  return secs > 0 && secs <= 60;
}

function thumb(t: any): string {
  return t?.medium?.url || t?.high?.url || t?.default?.url || '';
}

export function parseVideoItem(item: any): VideoSummary {
  const s = item.snippet ?? {};
  return {
    videoId: typeof item.id === 'string' ? item.id : item.id?.videoId,
    title: s.title ?? '', description: s.description ?? '', tags: s.tags ?? [],
    thumbnail: thumb(s.thumbnails), views: Number(item.statistics?.viewCount ?? 0),
    publishedAt: s.publishedAt ?? '', isShort: isShortByDuration(item.contentDetails?.duration ?? ''),
  };
}

export function parseChannelItem(item: any): ChannelSummary {
  const s = item.snippet ?? {}, st = item.statistics ?? {};
  return {
    channelId: item.id, title: s.title ?? '', thumbnail: thumb(s.thumbnails),
    subscribers: Number(st.subscriberCount ?? 0), views: Number(st.viewCount ?? 0),
    videoCount: Number(st.videoCount ?? 0),
  };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/youtube/parse.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Implement the network clients (thin wrappers over `parse`)**

```ts
// src/lib/youtube/data.ts
import { parseVideoItem, parseChannelItem } from './parse';
import type { VideoSummary, ChannelSummary } from '@/types/domain';

const API = 'https://www.googleapis.com/youtube/v3';
async function yt(token: string, path: string, params: Record<string, string>) {
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`YouTube API ${path} failed (${res.status})`);
  return res.json();
}

export async function getMyChannel(token: string): Promise<ChannelSummary & { uploadsPlaylist: string }> {
  const d = await yt(token, 'channels', { part: 'snippet,statistics,contentDetails', mine: 'true' });
  const item = d.items?.[0];
  if (!item) throw new Error('No channel found for this account.');
  return { ...parseChannelItem(item), uploadsPlaylist: item.contentDetails.relatedPlaylists.uploads };
}

export async function listMyUploads(token: string, max = 12): Promise<VideoSummary[]> {
  const ch = await getMyChannel(token);
  const pl = await yt(token, 'playlistItems', { part: 'contentDetails', playlistId: ch.uploadsPlaylist, maxResults: String(max) });
  const ids = (pl.items ?? []).map((i: any) => i.contentDetails.videoId).join(',');
  if (!ids) return [];
  return getVideosByIds(token, ids.split(','));
}

export async function getVideosByIds(token: string, ids: string[]): Promise<VideoSummary[]> {
  const d = await yt(token, 'videos', { part: 'snippet,contentDetails,statistics', id: ids.join(',') });
  return (d.items ?? []).map(parseVideoItem);
}

export async function searchVideos(token: string, q: string, max = 10): Promise<VideoSummary[]> {
  const d = await yt(token, 'search', { part: 'snippet', q, type: 'video', maxResults: String(max), order: 'relevance' });
  const ids = (d.items ?? []).map((i: any) => i.id.videoId).filter(Boolean);
  return ids.length ? getVideosByIds(token, ids) : [];
}

export async function getChannelByQuery(token: string, handleOrUrl: string): Promise<ChannelSummary | null> {
  const handle = handleOrUrl.trim().replace(/^https?:\/\/(www\.)?youtube\.com\//i, '').replace(/^@/, '').split(/[/?]/)[0];
  const d = await yt(token, 'search', { part: 'snippet', q: handle, type: 'channel', maxResults: '1' });
  const id = d.items?.[0]?.id?.channelId;
  if (!id) return null;
  const c = await yt(token, 'channels', { part: 'snippet,statistics', id });
  return c.items?.[0] ? parseChannelItem(c.items[0]) : null;
}
```

```ts
// src/lib/youtube/analytics.ts
export async function getBasicAnalytics(token: string, channelId: string): Promise<{ views28d: number; subscribersGained28d: number }> {
  const end = new Date(); const start = new Date(Date.now() - 28 * 864e5);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const params = new URLSearchParams({ ids: `channel==${channelId}`, startDate: fmt(start), endDate: fmt(end), metrics: 'views,subscribersGained' });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${params}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) return { views28d: 0, subscribersGained28d: 0 };
  const d = await res.json(); const row = d.rows?.[0] ?? [0, 0];
  return { views28d: Number(row[0] ?? 0), subscribersGained28d: Number(row[1] ?? 0) };
}
```

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: YouTube Data + Analytics clients with tested parsers"
```

---

## Phase 2 — Auth

### Task 8: Session helpers (signed cookie)

**Files:**
- Create: `src/lib/auth/session.ts`
- Test: `src/lib/auth/session.test.ts`

**Interfaces:**
- Consumes: `sign/verify` from `crypto.ts`, `getEnv()`.
- Produces: `SESSION_COOKIE = 'tb_session'`; `makeSessionValue(userId)`, `readUserId(cookieValue): string | null`; `getSessionUserId(): Promise<string|null>` (reads `next/headers` cookies); `setSessionCookie(userId)`, `clearSessionCookie()` (use `cookies()` from `next/headers`).

- [ ] **Step 1: Write the failing test (pure parts)**

```ts
// src/lib/auth/session.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { makeSessionValue, readUserId } from './session';
beforeEach(() => { process.env.APP_SECRET = 'x'.repeat(32); });

describe('session value', () => {
  it('round-trips a user id', () => {
    expect(readUserId(makeSessionValue('user-42'))).toBe('user-42');
  });
  it('rejects tampered values', () => {
    expect(readUserId(makeSessionValue('user-42') + 'z')).toBeNull();
    expect(readUserId('garbage')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/auth/session.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement**

```ts
// src/lib/auth/session.ts
import { cookies } from 'next/headers';
import { sign, verify } from './crypto';
import { getEnv } from '@/lib/env';

export const SESSION_COOKIE = 'tb_session';
export function makeSessionValue(userId: string): string { return sign(userId, getEnv().appSecret); }
export function readUserId(value: string): string | null { return verify(value, getEnv().appSecret); }

export function setSessionCookie(userId: string) {
  cookies().set(SESSION_COOKIE, makeSessionValue(userId), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  });
}
export function clearSessionCookie() { cookies().delete(SESSION_COOKIE); }
export async function getSessionUserId(): Promise<string | null> {
  const c = cookies().get(SESSION_COOKIE)?.value;
  return c ? readUserId(c) : null;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/auth/session.test.ts` — Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: signed session cookie helpers"
```

---

### Task 9: Google OAuth module + access-token provider

**Files:**
- Create: `src/lib/auth/oauth.ts`, `src/lib/auth/tokens.ts`
- Test: `src/lib/auth/oauth.test.ts`

**Interfaces:**
- Produces:
  - `oauth.ts`: `SCOPES: string[]`, `buildAuthUrl(state: string): string`, `exchangeCode(code): Promise<{ refreshToken: string; accessToken: string; expiry: Date; profile: { googleId: string; email: string; name?: string; image?: string } }>`, `refreshAccessToken(refreshToken): Promise<{ accessToken: string; expiry: Date }>`. Uses `google-auth-library` `OAuth2Client`.
  - `tokens.ts`: `getAccessTokenForUser(userId: string): Promise<string>` — loads `OAuthToken`, decrypts refresh token, refreshes, returns a valid access token (throws `NeedsReconnect` if refresh fails).

- [ ] **Step 1: Write the failing test for `buildAuthUrl`**

```ts
// src/lib/auth/oauth.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { buildAuthUrl, SCOPES } from './oauth';
beforeEach(() => {
  process.env.GOOGLE_CLIENT_ID = 'cid';
  process.env.GOOGLE_CLIENT_SECRET = 'secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:3000/api/auth/google/callback';
  process.env.AI_BASE_URL = 'http://x/v1'; process.env.AI_API_KEY = 'k'; process.env.AI_MODEL_ID = 'm';
  process.env.APP_SECRET = 'x'.repeat(32); process.env.DATABASE_URL = 'file:./dev.db';
});

describe('buildAuthUrl', () => {
  it('includes client id, redirect, offline access, state, and read-only scopes', () => {
    const url = new URL(buildAuthUrl('state-123'));
    expect(url.searchParams.get('client_id')).toBe('cid');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('state')).toBe('state-123');
    expect(url.searchParams.get('scope')).toContain('youtube.readonly');
    expect(SCOPES).toContain('https://www.googleapis.com/auth/yt-analytics.readonly');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/auth/oauth.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement `oauth.ts`**

```ts
// src/lib/auth/oauth.ts
import { OAuth2Client } from 'google-auth-library';
import { getEnv } from '@/lib/env';

export const SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];

function client(): OAuth2Client {
  const e = getEnv();
  return new OAuth2Client(e.googleClientId, e.googleClientSecret, e.googleRedirectUri);
}

export function buildAuthUrl(state: string): string {
  return client().generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: SCOPES, state, include_granted_scopes: true });
}

export async function exchangeCode(code: string) {
  const c = client();
  const { tokens } = await c.getToken(code);
  const ticket = tokens.id_token ? await c.verifyIdToken({ idToken: tokens.id_token, audience: getEnv().googleClientId }) : null;
  const p = ticket?.getPayload();
  if (!tokens.refresh_token) throw new Error('Google did not return a refresh token. Remove the app from your Google account permissions and reconnect.');
  return {
    refreshToken: tokens.refresh_token,
    accessToken: tokens.access_token ?? '',
    expiry: new Date(tokens.expiry_date ?? Date.now() + 3500_000),
    profile: { googleId: p?.sub ?? '', email: p?.email ?? '', name: p?.name, image: p?.picture },
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const c = client(); c.setCredentials({ refresh_token: refreshToken });
  const { credentials } = await c.refreshAccessToken();
  return { accessToken: credentials.access_token ?? '', expiry: new Date(credentials.expiry_date ?? Date.now() + 3500_000) };
}
```

- [ ] **Step 4: Implement `tokens.ts`**

```ts
// src/lib/auth/tokens.ts
import { prisma } from '@/lib/db';
import { decryptSecret } from './crypto';
import { refreshAccessToken } from './oauth';
import { getEnv } from '@/lib/env';

export class NeedsReconnect extends Error {}

export async function getAccessTokenForUser(userId: string): Promise<string> {
  const row = await prisma.oAuthToken.findUnique({ where: { userId } });
  if (!row) throw new NeedsReconnect('No YouTube connection on file.');
  try {
    const refreshToken = decryptSecret(row.encryptedRefreshToken, getEnv().appSecret);
    const { accessToken, expiry } = await refreshAccessToken(refreshToken);
    await prisma.oAuthToken.update({ where: { userId }, data: { accessTokenExpiry: expiry } });
    return accessToken;
  } catch {
    throw new NeedsReconnect('Could not refresh YouTube access. Please reconnect.');
  }
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/lib/auth/oauth.test.ts` — Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: Google OAuth url/exchange/refresh + per-user access token provider"
```

---

### Task 10: Auth route handlers (start, callback, logout) + current-user helper

**Files:**
- Create: `src/app/api/auth/google/start/route.ts`, `src/app/api/auth/google/callback/route.ts`, `src/app/api/auth/logout/route.ts`
- Create: `src/lib/auth/currentUser.ts`

**Interfaces:**
- Consumes: `buildAuthUrl, exchangeCode`, `encryptSecret`, `setSessionCookie/clearSessionCookie/getSessionUserId`, `prisma`, `getMyChannel`.
- Produces: working OAuth round-trip; `getCurrentUser(): Promise<User | null>`.

- [ ] **Step 1: Implement the start route (sets state cookie, redirects to Google)**

```ts
// src/app/api/auth/google/start/route.ts
import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { buildAuthUrl } from '@/lib/auth/oauth';

export async function GET() {
  const state = randomBytes(16).toString('hex');
  const res = NextResponse.redirect(buildAuthUrl(state));
  res.cookies.set('tb_oauth_state', state, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 });
  return res;
}
```

- [ ] **Step 2: Implement the callback route**

```ts
// src/app/api/auth/google/callback/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { exchangeCode } from '@/lib/auth/oauth';
import { encryptSecret } from '@/lib/auth/crypto';
import { setSessionCookie } from '@/lib/auth/session';
import { getMyChannel } from '@/lib/youtube/data';
import { prisma } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { SCOPES } from '@/lib/auth/oauth';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieState = req.cookies.get('tb_oauth_state')?.value;
  if (!code || !state || state !== cookieState) {
    return NextResponse.redirect(new URL('/login?error=oauth', req.url));
  }
  try {
    const { refreshToken, accessToken, profile } = await exchangeCode(code);
    let channelId: string | undefined;
    try { channelId = (await getMyChannel(accessToken)).channelId; } catch { /* channel optional */ }
    const user = await prisma.user.upsert({
      where: { googleId: profile.googleId },
      create: { googleId: profile.googleId, email: profile.email, name: profile.name, image: profile.image, channelId },
      update: { email: profile.email, name: profile.name, image: profile.image, channelId },
    });
    await prisma.oAuthToken.upsert({
      where: { userId: user.id },
      create: { userId: user.id, encryptedRefreshToken: encryptSecret(refreshToken, getEnv().appSecret), scope: SCOPES.join(' ') },
      update: { encryptedRefreshToken: encryptSecret(refreshToken, getEnv().appSecret), scope: SCOPES.join(' ') },
    });
    setSessionCookie(user.id);
    return NextResponse.redirect(new URL('/feed', req.url));
  } catch (e) {
    return NextResponse.redirect(new URL('/login?error=exchange', req.url));
  }
}
```

- [ ] **Step 3: Implement logout + current-user helper**

```ts
// src/app/api/auth/logout/route.ts
import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth/session';
export async function POST(req: Request) { clearSessionCookie(); return NextResponse.redirect(new URL('/login', req.url)); }
```

```ts
// src/lib/auth/currentUser.ts
import { prisma } from '@/lib/db';
import { getSessionUserId } from './session';
export async function getCurrentUser() {
  const id = await getSessionUserId();
  return id ? prisma.user.findUnique({ where: { id } }) : null;
}
```

- [ ] **Step 4: Manual verification (real OAuth round-trip)**

Pre-req: fill `.env.local` with real Google creds; register the redirect URI in Google Console; add yourself as a Test User.
Run: `npm run dev`, visit `http://localhost:3000/api/auth/google/start`.
Expected: Google consent → redirect back to `/feed` (will render after Task 11); a `User` + `OAuthToken` row exist (`npx prisma studio` to confirm). The `tb_session` cookie is set.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: Google OAuth start/callback/logout routes + current user"
```

---

## Phase 3 — App shell & tabs

### Task 11: App shell, sidebar, auth guard, login page

**Files:**
- Create: `src/app/login/page.tsx`, `src/app/(app)/layout.tsx`, `src/components/Sidebar.tsx`, `src/components/SidebarLink.tsx`
- Modify: `tailwind.config.ts` (add brand color), `src/app/globals.css` (base styles)

**Interfaces:**
- Consumes: `getCurrentUser`.
- Produces: authenticated layout that redirects to `/login` when signed out and renders `<Sidebar/>` + page content. Brand accent token `brand` (teal `#14B8A6`).

- [ ] **Step 1: Add brand color to Tailwind**

In `tailwind.config.ts`, under `theme.extend.colors`, add: `brand: { DEFAULT: '#14B8A6', dark: '#0f766e' }, sidebar: '#0b0f14'`.

- [ ] **Step 2: Login page**

```tsx
// src/app/login/page.tsx
export default function Login({ searchParams }: { searchParams: { error?: string } }) {
  return (
    <main className="min-h-screen grid place-items-center bg-slate-50">
      <div className="w-full max-w-sm rounded-2xl border bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-4 h-10 w-10 rounded-xl bg-brand" />
        <h1 className="text-xl font-semibold">TubeBoost</h1>
        <p className="mt-1 text-sm text-slate-500">Optimize your YouTube videos with AI.</p>
        {searchParams.error && <p className="mt-3 text-sm text-red-600">Sign-in failed. Please try again.</p>}
        <a href="/api/auth/google/start"
           className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand-dark">
          Sign in with Google
        </a>
        <p className="mt-3 text-xs text-slate-400">Read-only access to your channel.</p>
      </div>
    </main>
  );
}
```

- [ ] **Step 3: Sidebar components**

```tsx
// src/components/SidebarLink.tsx
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
export function SidebarLink({ href, label, icon }: { href: string; label: string; icon: string }) {
  const active = usePathname() === href;
  return (
    <Link href={href}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5'}`}>
      <span aria-hidden>{icon}</span>{label}
    </Link>
  );
}
```

```tsx
// src/components/Sidebar.tsx
import { SidebarLink } from './SidebarLink';
type U = { name: string | null; image: string | null };
export function Sidebar({ user }: { user: U }) {
  return (
    <aside className="flex h-screen w-64 flex-col bg-sidebar p-3 text-white">
      <div className="mb-4 flex items-center gap-2 px-2 py-1"><div className="h-7 w-7 rounded-lg bg-brand" /><span className="font-semibold">TubeBoost</span></div>
      <nav className="space-y-1">
        <SidebarLink href="/chat" label="New Chat" icon="✏️" />
        <SidebarLink href="/feed" label="Feed" icon="◫" />
        <SidebarLink href="/optimize" label="Optimize" icon="⚡" />
        <SidebarLink href="/research" label="Research" icon="🔍" />
        <SidebarLink href="/competitors" label="Competitors" icon="👥" />
      </nav>
      <div className="mt-auto flex items-center gap-2 border-t border-white/10 pt-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {user.image && <img src={user.image} alt="" className="h-8 w-8 rounded-full" />}
        <span className="truncate text-sm">{user.name ?? 'My Channel'}</span>
      </div>
    </aside>
  );
}
```

- [ ] **Step 4: Authenticated layout (guard)**

```tsx
// src/app/(app)/layout.tsx
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { Sidebar } from '@/components/Sidebar';
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return (
    <div className="flex">
      <Sidebar user={{ name: user.name, image: user.image }} />
      <main className="h-screen flex-1 overflow-y-auto bg-slate-50">{children}</main>
    </div>
  );
}
```

- [ ] **Step 5: Verify the guard + shell**

Run: `npm run dev`. Visit `/feed` while logged out → redirected to `/login`. Complete sign-in → sidebar renders with the five tabs and your channel name. (Tabs 404 until built — expected.)

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: app shell, sidebar, auth guard, login page"
```

---

### Task 12: Shared UI — ScoreRing + VideoCard

**Files:**
- Create: `src/components/ScoreRing.tsx`, `src/components/VideoThumb.tsx`
- Test: `src/components/ScoreRing.test.tsx`

**Interfaces:**
- Produces: `<ScoreRing score={n} delta?={n} size?={number} />` (circular SVG progress, color by band: <50 red, <75 amber, ≥75 brand-green); `<VideoThumb src title isShort />`.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ScoreRing.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ScoreRing } from './ScoreRing';

describe('ScoreRing', () => {
  it('renders the score and an optional delta', () => {
    render(<ScoreRing score={82} delta={18} />);
    expect(screen.getByText('82')).toBeTruthy();
    expect(screen.getByText('+18')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ScoreRing.test.tsx` — Expected: FAIL.

- [ ] **Step 3: Implement**

```tsx
// src/components/ScoreRing.tsx
export function ScoreRing({ score, delta, size = 72 }: { score: number; delta?: number; size?: number }) {
  const r = (size - 10) / 2, c = 2 * Math.PI * r;
  const color = score < 50 ? '#ef4444' : score < 75 ? '#f59e0b' : '#14B8A6';
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e5e7eb" strokeWidth={6} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={6} fill="none"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} strokeLinecap="round" />
      </svg>
      <div className="absolute text-center">
        <div className="text-lg font-bold" style={{ color }}>{score}</div>
        {typeof delta === 'number' && delta !== 0 && <div className="text-[10px] font-semibold text-emerald-600">+{delta}</div>}
      </div>
    </div>
  );
}
```

```tsx
// src/components/VideoThumb.tsx
export function VideoThumb({ src, title, isShort }: { src: string; title: string; isShort?: boolean }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-slate-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt={title} className="h-full w-full object-cover" />}
      {isShort && <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">SHORT</span>}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ScoreRing.test.tsx` — Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: ScoreRing + VideoThumb shared components"
```

---

### Task 13: New Chat (streaming chat API + UI + thread persistence)

**Files:**
- Create: `src/app/api/ai/chat/route.ts`, `src/app/(app)/chat/page.tsx`, `src/components/ChatPanel.tsx`
- Create: `src/lib/youtube/context.ts` (loads channel summary for prompt context, best-effort)

**Interfaces:**
- API `POST /api/ai/chat` body `{ threadId?: string; message: string }` → streams assistant text (SSE/plain). On first message, creates a `ChatThread` (title = first 40 chars), persists user + assistant `ChatMessage`. Returns `x-thread-id` response header.
- Consumes: `getCurrentUser`, `getAccessTokenForUser`, `getMyChannel`, `aiChatStream`, `chatSystemPrompt`.

- [ ] **Step 1: Implement channel context helper**

```ts
// src/lib/youtube/context.ts
import { getAccessTokenForUser } from '@/lib/auth/tokens';
import { getMyChannel } from './data';
import type { ChannelSummary } from '@/types/domain';
export async function loadChannelContext(userId: string): Promise<ChannelSummary | undefined> {
  try { const t = await getAccessTokenForUser(userId); return await getMyChannel(t); } catch { return undefined; }
}
```

- [ ] **Step 2: Implement the chat route**

```ts
// src/app/api/ai/chat/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';
import { aiChatStream, type ChatMsg } from '@/lib/ai/client';
import { chatSystemPrompt } from '@/lib/ai/prompts';
import { loadChannelContext } from '@/lib/youtube/context';

const Body = z.object({ threadId: z.string().optional(), message: z.string().min(1).max(4000) });

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  const { message } = parsed.data;

  let threadId = parsed.data.threadId;
  if (!threadId) {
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

  const upstream = await aiChatStream(messages);
  let full = '';
  const tee = new TransformStream({
    transform(chunk, controller) { full += new TextDecoder().decode(chunk); controller.enqueue(chunk); },
    async flush() { await prisma.chatMessage.create({ data: { threadId: threadId!, role: 'assistant', content: full } }); },
  });
  return new Response(upstream.pipeThrough(tee), { headers: { 'content-type': 'text/plain; charset=utf-8', 'x-thread-id': threadId } });
}
```

- [ ] **Step 3: Implement ChatPanel (client) + page**

```tsx
// src/components/ChatPanel.tsx
'use client';
import { useState, useRef } from 'react';
type Msg = { role: 'user' | 'assistant'; content: string };
export function ChatPanel() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const threadId = useRef<string | undefined>(undefined);

  async function send() {
    const message = input.trim(); if (!message || busy) return;
    setInput(''); setBusy(true);
    setMsgs((m) => [...m, { role: 'user', content: message }, { role: 'assistant', content: '' }]);
    const res = await fetch('/api/ai/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ threadId: threadId.current, message }) });
    threadId.current = res.headers.get('x-thread-id') ?? threadId.current;
    const reader = res.body!.getReader(); const dec = new TextDecoder();
    for (;;) { const { done, value } = await reader.read(); if (done) break;
      const text = dec.decode(value);
      setMsgs((m) => { const copy = [...m]; copy[copy.length - 1] = { role: 'assistant', content: copy[copy.length - 1].content + text }; return copy; });
    }
    setBusy(false);
  }
  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col p-6">
      <div className="flex-1 space-y-4 overflow-y-auto">
        {msgs.length === 0 && <p className="mt-20 text-center text-slate-400">Ask anything about growing your channel.</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`rounded-2xl px-4 py-3 ${m.role === 'user' ? 'ml-auto max-w-[80%] bg-brand text-white' : 'max-w-[80%] bg-white shadow-sm'}`}>
            <p className="whitespace-pre-wrap text-sm">{m.content || '…'}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder="Message TubeBoost…" className="flex-1 rounded-xl border px-4 py-3 outline-none focus:border-brand" />
        <button onClick={send} disabled={busy} className="rounded-xl bg-brand px-5 font-medium text-white disabled:opacity-50">Send</button>
      </div>
    </div>
  );
}
```

```tsx
// src/app/(app)/chat/page.tsx
import { ChatPanel } from '@/components/ChatPanel';
export default function ChatPage() { return <ChatPanel />; }
```

- [ ] **Step 4: Verify streaming + persistence**

Run: `npm run dev`, sign in, open `/chat`, send "Give me 3 video ideas". Expected: tokens stream in; refresh and check `npx prisma studio` → a `ChatThread` with two `ChatMessage` rows. (Requires a working `AI_*` endpoint.)

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: New Chat — streaming AI chat with thread persistence"
```

---

### Task 14: Optimize (single-video deep dive)

**Files:**
- Create: `src/app/api/youtube/videos/route.ts`, `src/app/api/optimize/route.ts`, `src/app/(app)/optimize/page.tsx`, `src/components/OptimizePanel.tsx`, `src/components/CopyButton.tsx`
- Create: `src/lib/optimize.ts` (shared orchestration used by Optimize + Feed)

**Interfaces:**
- `lib/optimize.ts`: `optimizeVideo(userId, video: VideoSummary, force = false): Promise<OptimizeResult & { videoId: string }>` — checks `VideoScore` cache (skip if `force`), else computes `scoreVideo`, calls `aiJson(optimizePrompt, SuggestionSchema)`, computes `projectScore`, upserts cache.
- `GET /api/youtube/videos` → `VideoSummary[]` for the user (via `listMyUploads`).
- `POST /api/optimize` body `{ videoId, force? }` → `OptimizeResult`.

- [ ] **Step 1: Implement shared orchestration**

```ts
// src/lib/optimize.ts
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { scoreVideo, projectScore } from '@/lib/score/scoreVideo';
import { aiJson } from '@/lib/ai/client';
import { optimizePrompt } from '@/lib/ai/prompts';
import type { VideoSummary, OptimizeResult, VideoMetadata } from '@/types/domain';

const SuggestionSchema = z.object({
  title: z.string().min(1), description: z.string().min(1),
  tags: z.array(z.string()).max(40), reasoning: z.string().default(''),
});

function toMeta(v: VideoSummary): VideoMetadata {
  return { videoId: v.videoId, title: v.title, description: v.description, tags: v.tags, hasCustomThumbnail: Boolean(v.thumbnail), isShort: v.isShort };
}

export async function optimizeVideo(userId: string, v: VideoSummary, force = false): Promise<OptimizeResult & { videoId: string }> {
  if (!force) {
    const cached = await prisma.videoScore.findUnique({ where: { userId_videoId: { userId, videoId: v.videoId } } });
    if (cached) {
      const suggestion = JSON.parse(cached.suggestionJson);
      return { videoId: v.videoId, current: scoreVideo(toMeta(v)), suggestion, projected: projectScore(toMeta(v), suggestion) };
    }
  }
  const meta = toMeta(v);
  const current = scoreVideo(meta);
  const suggestion = await aiJson(optimizePrompt(meta), SuggestionSchema);
  const projected = projectScore(meta, suggestion);
  await prisma.videoScore.upsert({
    where: { userId_videoId: { userId, videoId: v.videoId } },
    create: { userId, videoId: v.videoId, currentScore: current.score, projectedScore: projected.score, suggestionJson: JSON.stringify(suggestion) },
    update: { currentScore: current.score, projectedScore: projected.score, suggestionJson: JSON.stringify(suggestion) },
  });
  return { videoId: v.videoId, current, suggestion, projected };
}
```

- [ ] **Step 2: Implement the two routes**

```ts
// src/app/api/youtube/videos/route.ts
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { listMyUploads } from '@/lib/youtube/data';
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const token = await getAccessTokenForUser(user.id);
    return NextResponse.json({ videos: await listMyUploads(token, 24) });
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
```

```ts
// src/app/api/optimize/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser } from '@/lib/auth/tokens';
import { getVideosByIds } from '@/lib/youtube/data';
import { optimizeVideo } from '@/lib/optimize';
const Body = z.object({ videoId: z.string().min(1), force: z.boolean().optional() });
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = Body.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  try {
    const token = await getAccessTokenForUser(user.id);
    const [video] = await getVideosByIds(token, [p.data.videoId]);
    if (!video) return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    return NextResponse.json(await optimizeVideo(user.id, video, p.data.force));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
```

- [ ] **Step 3: Implement CopyButton + OptimizePanel + page**

```tsx
// src/components/CopyButton.tsx
'use client';
import { useState } from 'react';
export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1200); }}
    className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50">{done ? 'Copied!' : label}</button>;
}
```

```tsx
// src/components/OptimizePanel.tsx
'use client';
import { useEffect, useState } from 'react';
import { ScoreRing } from './ScoreRing';
import { VideoThumb } from './VideoThumb';
import { CopyButton } from './CopyButton';
import type { VideoSummary, OptimizeResult } from '@/types/domain';

export function OptimizePanel() {
  const [videos, setVideos] = useState<VideoSummary[]>([]);
  const [sel, setSel] = useState<VideoSummary | null>(null);
  const [res, setRes] = useState<OptimizeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { fetch('/api/youtube/videos').then(async (r) => {
    if (r.ok) setVideos((await r.json()).videos); else setErr((await r.json()).error ?? 'Failed to load videos');
  }); }, []);

  async function run(v: VideoSummary, force = false) {
    setSel(v); setRes(null); setBusy(true); setErr('');
    const r = await fetch('/api/optimize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ videoId: v.videoId, force }) });
    if (r.ok) setRes(await r.json()); else setErr((await r.json()).error ?? 'Optimization failed');
    setBusy(false);
  }

  if (sel && (res || busy)) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <button onClick={() => { setSel(null); setRes(null); }} className="mb-4 text-sm text-slate-500">← All videos</button>
        <h1 className="text-xl font-semibold">{sel.title}</h1>
        {busy && <p className="mt-6 text-slate-500">Analyzing with AI…</p>}
        {err && <p className="mt-6 text-red-600">{err}</p>}
        {res && (
          <div className="mt-6 grid gap-6">
            <div className="flex items-center gap-6 rounded-xl bg-white p-5 shadow-sm">
              <ScoreRing score={res.current.score} size={88} /><span className="text-slate-400">→</span>
              <ScoreRing score={res.projected.score} delta={res.projected.score - res.current.score} size={88} />
              <button onClick={() => run(sel, true)} className="ml-auto rounded-lg border px-3 py-2 text-sm">Regenerate</button>
            </div>
            <Field title="Suggested title" value={res.suggestion.title} />
            <Field title="Suggested description" value={res.suggestion.description} multiline />
            <Field title="Suggested tags" value={res.suggestion.tags.join(', ')} />
            <div className="rounded-xl bg-white p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-semibold">Why</h3>
              <p className="text-sm text-slate-600">{res.suggestion.reasoning}</p>
              <ul className="mt-3 space-y-1 text-sm">
                {res.current.breakdown.map((b) => (
                  <li key={b.id} className={b.ok ? 'text-emerald-600' : 'text-slate-500'}>{b.ok ? '✓' : '○'} {b.label} — {b.points}/{b.max}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="p-6">
      <h1 className="mb-4 text-xl font-semibold">Optimize a video</h1>
      {err && <p className="mb-4 text-red-600">{err}</p>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {videos.map((v) => (
          <button key={v.videoId} onClick={() => run(v)} className="rounded-xl bg-white p-2 text-left shadow-sm hover:ring-2 hover:ring-brand">
            <VideoThumb src={v.thumbnail} title={v.title} isShort={v.isShort} />
            <p className="mt-2 line-clamp-2 text-sm font-medium">{v.title}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
function Field({ title, value, multiline }: { title: string; value: string; multiline?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">{title}</h3><CopyButton text={value} /></div>
      <p className={`text-sm text-slate-700 ${multiline ? 'whitespace-pre-wrap' : ''}`}>{value}</p>
    </div>
  );
}
```

```tsx
// src/app/(app)/optimize/page.tsx
import { OptimizePanel } from '@/components/OptimizePanel';
export default function OptimizePage() { return <OptimizePanel />; }
```

- [ ] **Step 4: Verify**

Run dev, sign in, open `/optimize`. Expected: your videos load as a grid; clicking one shows current→projected rings, AI suggestions with Copy buttons, and the rubric breakdown; Regenerate refetches. Second click on the same video is instant (cache).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat: Optimize tab — video grid + AI deep-dive with cached scores"
```

---

### Task 15: Feed (Shorts/Reels-style scroll of recommendations)

**Files:**
- Create: `src/app/api/feed/route.ts`, `src/app/(app)/feed/page.tsx`, `src/components/FeedScroller.tsx`, `src/components/FeedCard.tsx`

**Interfaces:**
- `GET /api/feed` → `{ cards: (OptimizeResult & { video: VideoSummary })[] }` — runs `optimizeVideo` (cache-first) over the user's recent uploads.
- Consumes: `listMyUploads`, `optimizeVideo`. UI is a vertical scroll-snap container, one full-height card per video.

- [ ] **Step 1: Implement the feed route**

```ts
// src/app/api/feed/route.ts
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser, NeedsReconnect } from '@/lib/auth/tokens';
import { listMyUploads } from '@/lib/youtube/data';
import { optimizeVideo } from '@/lib/optimize';
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const token = await getAccessTokenForUser(user.id);
    const videos = await listMyUploads(token, 10);
    const cards = [];
    for (const v of videos) { try { cards.push({ ...(await optimizeVideo(user.id, v)), video: v }); } catch { /* skip a failed card */ } }
    return NextResponse.json({ cards });
  } catch (e) {
    const status = e instanceof NeedsReconnect ? 409 : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
```

- [ ] **Step 2: Implement FeedCard + FeedScroller + page**

```tsx
// src/components/FeedCard.tsx
'use client';
import { ScoreRing } from './ScoreRing';
import { VideoThumb } from './VideoThumb';
import { CopyButton } from './CopyButton';
import type { OptimizeResult, VideoSummary } from '@/types/domain';
export function FeedCard({ card }: { card: OptimizeResult & { video: VideoSummary } }) {
  const delta = card.projected.score - card.current.score;
  return (
    <section className="flex h-full snap-start items-center justify-center p-6">
      <div className="grid w-full max-w-3xl gap-5 rounded-2xl bg-white p-6 shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-40 shrink-0"><VideoThumb src={card.video.thumbnail} title={card.video.title} isShort={card.video.isShort} /></div>
          <div className="flex-1"><p className="line-clamp-2 font-medium">{card.video.title}</p>
            <p className="text-sm text-slate-400">{card.video.views.toLocaleString()} views</p></div>
          <div className="flex items-center gap-2"><ScoreRing score={card.current.score} /><span className="text-slate-300">→</span><ScoreRing score={card.projected.score} delta={delta} /></div>
        </div>
        <Row label="Better title" value={card.suggestion.title} />
        <Row label="Better description" value={card.suggestion.description} multiline />
        <Row label="Add tags" value={card.suggestion.tags.join(', ')} />
      </div>
    </section>
  );
}
function Row({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="rounded-xl border p-4">
      <div className="mb-1 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-brand">{label}</span><CopyButton text={value} /></div>
      <p className={`text-sm text-slate-700 ${multiline ? 'line-clamp-4 whitespace-pre-wrap' : ''}`}>{value}</p>
    </div>
  );
}
```

```tsx
// src/components/FeedScroller.tsx
'use client';
import { useEffect, useState } from 'react';
import { FeedCard } from './FeedCard';
import type { OptimizeResult, VideoSummary } from '@/types/domain';
type Card = OptimizeResult & { video: VideoSummary };
export function FeedScroller() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { fetch('/api/feed').then(async (r) => {
    if (r.ok) setCards((await r.json()).cards);
    else setErr(r.status === 409 ? 'Connect your YouTube channel to see your feed.' : (await r.json()).error ?? 'Failed to load feed');
  }); }, []);
  if (err) return <p className="p-10 text-center text-slate-500">{err}</p>;
  if (!cards) return <p className="p-10 text-center text-slate-400">Building your recommendations…</p>;
  if (cards.length === 0) return <p className="p-10 text-center text-slate-400">No videos found on your channel yet.</p>;
  return <div className="h-screen snap-y snap-mandatory overflow-y-scroll">{cards.map((c) => <FeedCard key={c.videoId} card={c} />)}</div>;
}
```

```tsx
// src/app/(app)/feed/page.tsx
import { FeedScroller } from '@/components/FeedScroller';
export default function FeedPage() { return <FeedScroller />; }
```

- [ ] **Step 3: Verify**

Run dev, open `/feed`. Expected: full-height cards you can scroll/snap through; each shows current→projected score and copyable title/description/tags. Disconnected users see the connect prompt.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: Feed — reels-style scroll of AI recommendation cards"
```

---

### Task 16: Research (keyword + title ideas)

**Files:**
- Create: `src/app/api/research/route.ts`, `src/app/(app)/research/page.tsx`, `src/components/ResearchPanel.tsx`

**Interfaces:**
- `POST /api/research` body `{ topic }` → `{ keywords: {phrase, interest, competition}[]; titleIdeas: string[] }` via `aiJson(researchPrompt, ResearchSchema)`. Optionally enriches with a YouTube `searchVideos` count signal (best-effort, not required).

- [ ] **Step 1: Implement the route**

```ts
// src/app/api/research/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { aiJson } from '@/lib/ai/client';
import { researchPrompt } from '@/lib/ai/prompts';
const Body = z.object({ topic: z.string().min(2).max(120) });
const ResearchSchema = z.object({
  keywords: z.array(z.object({ phrase: z.string(), interest: z.enum(['low', 'medium', 'high']), competition: z.enum(['low', 'medium', 'high']) })),
  titleIdeas: z.array(z.string()),
});
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = Body.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: 'Enter a topic (2–120 chars).' }, { status: 400 });
  try { return NextResponse.json(await aiJson(researchPrompt(p.data.topic), ResearchSchema)); }
  catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
```

- [ ] **Step 2: Implement the panel + page**

```tsx
// src/components/ResearchPanel.tsx
'use client';
import { useState } from 'react';
import { CopyButton } from './CopyButton';
type R = { keywords: { phrase: string; interest: string; competition: string }[]; titleIdeas: string[] };
const tone: Record<string, string> = { low: 'bg-red-100 text-red-700', medium: 'bg-amber-100 text-amber-700', high: 'bg-emerald-100 text-emerald-700' };
export function ResearchPanel() {
  const [topic, setTopic] = useState(''); const [res, setRes] = useState<R | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function go() {
    if (topic.trim().length < 2) return; setBusy(true); setErr(''); setRes(null);
    const r = await fetch('/api/research', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topic }) });
    if (r.ok) setRes(await r.json()); else setErr((await r.json()).error ?? 'Research failed'); setBusy(false);
  }
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-1 text-xl font-semibold">Keyword research</h1>
      <p className="mb-4 text-sm text-slate-500">Estimates are AI-derived, not exact search volume.</p>
      <div className="flex gap-2">
        <input value={topic} onChange={(e) => setTopic(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()}
          placeholder="e.g. beginner drone photography" className="flex-1 rounded-xl border px-4 py-3 outline-none focus:border-brand" />
        <button onClick={go} disabled={busy} className="rounded-xl bg-brand px-5 font-medium text-white disabled:opacity-50">{busy ? '…' : 'Research'}</button>
      </div>
      {err && <p className="mt-4 text-red-600">{err}</p>}
      {res && (
        <div className="mt-6 grid gap-6">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold">Keywords</h3>
            <ul className="divide-y">
              {res.keywords.map((k, i) => (
                <li key={i} className="flex items-center justify-between py-2">
                  <span className="text-sm">{k.phrase}</span>
                  <span className="flex gap-2 text-xs">
                    <span className={`rounded px-2 py-0.5 ${tone[k.interest]}`}>interest: {k.interest}</span>
                    <span className={`rounded px-2 py-0.5 ${tone[k.competition]}`}>competition: {k.competition}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold">Title ideas</h3>
            <ul className="space-y-2">
              {res.titleIdeas.map((t, i) => (
                <li key={i} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                  <span className="text-sm">{t}</span><CopyButton text={t} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
```

```tsx
// src/app/(app)/research/page.tsx
import { ResearchPanel } from '@/components/ResearchPanel';
export default function ResearchPage() { return <ResearchPanel />; }
```

- [ ] **Step 3: Verify**

Run dev, open `/research`, search a topic. Expected: keyword list with interest/competition chips + copyable title ideas; the "estimates" disclaimer is visible.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "feat: Research tab — AI keyword + title ideas"
```

---

### Task 17: Competitors (track channels + outliers)

**Files:**
- Create: `src/app/api/competitors/route.ts`, `src/app/api/competitors/[id]/route.ts`, `src/app/(app)/competitors/page.tsx`, `src/components/CompetitorsPanel.tsx`
- Create: `src/lib/youtube/outliers.ts`

**Interfaces:**
- `lib/youtube/outliers.ts`: `findOutliers(videos: VideoSummary[]): VideoSummary[]` (pure — returns videos with `views > 1.5 × median`), tested.
- `GET /api/competitors` → `{ competitors: {id, channelId, title, thumbnail}[] }`. `POST` body `{ handleOrUrl }` → resolves via `getChannelByQuery`, stores `Competitor`. `DELETE /api/competitors/[id]`.

- [ ] **Step 1: Write the failing test for outliers**

```ts
// src/lib/youtube/outliers.test.ts
import { describe, it, expect } from 'vitest';
import { findOutliers } from './outliers';
import type { VideoSummary } from '@/types/domain';
const mk = (id: string, views: number): VideoSummary => ({ videoId: id, title: id, description: '', tags: [], thumbnail: '', views, publishedAt: '', isShort: false });
describe('findOutliers', () => {
  it('returns videos far above the median', () => {
    const out = findOutliers([mk('a', 100), mk('b', 110), mk('c', 90), mk('d', 1000)]);
    expect(out.map((v) => v.videoId)).toContain('d');
    expect(out.map((v) => v.videoId)).not.toContain('a');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/youtube/outliers.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement outliers**

```ts
// src/lib/youtube/outliers.ts
import type { VideoSummary } from '@/types/domain';
export function findOutliers(videos: VideoSummary[]): VideoSummary[] {
  if (videos.length < 3) return [];
  const sorted = [...videos].map((v) => v.views).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 1;
  return videos.filter((v) => v.views > median * 1.5).sort((a, b) => b.views - a.views);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/youtube/outliers.test.ts` — Expected: PASS.

- [ ] **Step 5: Implement routes**

```ts
// src/app/api/competitors/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { getAccessTokenForUser } from '@/lib/auth/tokens';
import { getChannelByQuery } from '@/lib/youtube/data';
import { prisma } from '@/lib/db';
const Body = z.object({ handleOrUrl: z.string().min(1) });
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const competitors = await prisma.competitor.findMany({ where: { userId: user.id }, orderBy: { addedAt: 'desc' } });
  return NextResponse.json({ competitors });
}
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = Body.safeParse(await req.json());
  if (!p.success) return NextResponse.json({ error: 'Enter a channel URL or @handle.' }, { status: 400 });
  try {
    const token = await getAccessTokenForUser(user.id);
    const ch = await getChannelByQuery(token, p.data.handleOrUrl);
    if (!ch) return NextResponse.json({ error: 'Channel not found.' }, { status: 404 });
    const competitor = await prisma.competitor.upsert({
      where: { userId_channelId: { userId: user.id, channelId: ch.channelId } },
      create: { userId: user.id, channelId: ch.channelId, title: ch.title, thumbnail: ch.thumbnail },
      update: { title: ch.title, thumbnail: ch.thumbnail },
    });
    return NextResponse.json({ competitor, stats: ch });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 502 }); }
}
```

```ts
// src/app/api/competitors/[id]/route.ts
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { prisma } from '@/lib/db';
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await prisma.competitor.deleteMany({ where: { id: params.id, userId: user.id } });
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 6: Implement panel + page**

```tsx
// src/components/CompetitorsPanel.tsx
'use client';
import { useEffect, useState } from 'react';
type C = { id: string; channelId: string; title: string; thumbnail?: string };
export function CompetitorsPanel() {
  const [list, setList] = useState<C[]>([]); const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function load() { const r = await fetch('/api/competitors'); if (r.ok) setList((await r.json()).competitors); }
  useEffect(() => { load(); }, []);
  async function add() {
    if (!input.trim()) return; setBusy(true); setErr('');
    const r = await fetch('/api/competitors', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ handleOrUrl: input }) });
    if (r.ok) { setInput(''); await load(); } else setErr((await r.json()).error ?? 'Failed to add'); setBusy(false);
  }
  async function remove(id: string) { await fetch(`/api/competitors/${id}`, { method: 'DELETE' }); load(); }
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-xl font-semibold">Competitors</h1>
      <div className="flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Channel URL or @handle" className="flex-1 rounded-xl border px-4 py-3 outline-none focus:border-brand" />
        <button onClick={add} disabled={busy} className="rounded-xl bg-brand px-5 font-medium text-white disabled:opacity-50">Add</button>
      </div>
      {err && <p className="mt-3 text-red-600">{err}</p>}
      <ul className="mt-6 space-y-2">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.thumbnail && <img src={c.thumbnail} alt="" className="h-10 w-10 rounded-full" />}
            <span className="flex-1 font-medium">{c.title}</span>
            <a href={`https://youtube.com/channel/${c.channelId}`} target="_blank" className="text-sm text-brand">View</a>
            <button onClick={() => remove(c.id)} className="text-sm text-slate-400 hover:text-red-600">Remove</button>
          </li>
        ))}
        {list.length === 0 && <p className="text-slate-400">Add a competitor channel to start tracking.</p>}
      </ul>
    </div>
  );
}
```

```tsx
// src/app/(app)/competitors/page.tsx
import { CompetitorsPanel } from '@/components/CompetitorsPanel';
export default function CompetitorsPage() { return <CompetitorsPanel />; }
```

- [ ] **Step 7: Verify**

Run dev, open `/competitors`, add a channel by `@handle` or URL. Expected: it resolves and appears in the list; Remove deletes it; refresh persists.

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "feat: Competitors tab — track channels + outlier helper"
```

---

## Phase 4 — Polish & docs

### Task 18: README setup guide + run the full test suite

**Files:**
- Create: `README.md`

**Interfaces:** none (docs + verification).

- [ ] **Step 1: Write `README.md`**

Include: prerequisites (Node 18+), `npm install`, copy `.env.example` → `.env.local` and fill values, the **exact Google Console redirect URI** (`http://localhost:3000/api/auth/google/callback`) and JS origin, the OAuth consent-screen scopes + Test User note, `npx prisma migrate dev`, `npm run dev`, and a short "How it works / honest-metrics" section. Keep under 150 lines.

- [ ] **Step 2: Run the entire unit suite**

Run: `npm test`
Expected: all Vitest suites pass (env, crypto, scoreVideo, ai client, youtube parse, session, oauth, ScoreRing, outliers).

- [ ] **Step 3: Production build smoke test**

Run: `npm run build`
Expected: build completes with no type errors.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "docs: add README setup guide; verify tests + build"
```

---

## Self-review

**Spec coverage:**
- Google OAuth read-only → Tasks 9–10 (scopes in Task 9, round-trip in 10). ✓
- Owner-set OpenAI-compatible AI, key server-only → Task 6 + all `/api/ai|optimize|research` routes. ✓
- Five tabs → New Chat (13), Feed (15), Optimize (14), Research (16), Competitors (17). ✓
- Deterministic score + projection powering Feed/Optimize → Task 5, used in 14/15. ✓
- SQLite/Prisma persistence (users, encrypted tokens, threads, scores, competitors) → Task 3 + usage throughout. ✓
- Encrypted refresh tokens, signed session, zod validation → Tasks 4, 8, and every route. ✓
- VidIQ-style UI (sidebar, rings, cards) → Tasks 11–17. ✓
- Redirect URIs documented → Global Constraints + Task 18 README. ✓
- Honest "estimates" labeling → Task 16 panel copy + README. ✓

**Placeholder scan:** No "TBD/TODO/handle edge cases" left; every code step contains complete code. README step describes exact required contents (acceptable for a docs deliverable). ✓

**Type consistency:** `VideoSummary`, `VideoMetadata`, `ScoreResult`, `Suggestion`, `OptimizeResult`, `ChannelSummary` defined once in Task 5's `src/types/domain.ts` and consumed unchanged in Tasks 6, 7, 13–17. `optimizeVideo`/`scoreVideo`/`projectScore`/`aiJson`/`aiChatStream`/`getAccessTokenForUser` signatures match across producer/consumer tasks. ✓

**Note for executor:** Tasks 1–9, 12, and the outliers/parse helpers are unit-testable offline. Tasks 10, 13–17 require real `GOOGLE_*` and `AI_*` credentials in `.env.local` for their manual verification steps.
