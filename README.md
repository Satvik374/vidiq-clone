# TubeBoost — VidIQ-style YouTube AI Optimizer

Sign in with Google, connect your YouTube channel (read-only), and use an owner-provided
AI to optimize your Shorts and long-form videos. Five tabs — **New Chat, Feed, Optimize,
Research, Competitors** — in a VidIQ-style dark-sidebar UI.

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · Prisma + SQLite ·
`google-auth-library` (OAuth) · OpenAI-compatible AI · Vitest.

## Prerequisites

- Node.js 18+ (developed on 20/24) and npm.
- A Google Cloud project with OAuth credentials (below).
- An OpenAI-compatible AI endpoint (base URL, API key, model id).

## Setup

```bash
npm install
cp .env.example .env.local        # then fill in the values (see below)
npx prisma migrate dev            # creates the SQLite database
npm run dev                       # http://localhost:3000
```

> The Prisma CLI also reads `.env` (already created with `DATABASE_URL`). Keep real
> secrets in `.env.local`, which is gitignored.

## Environment variables (`.env.local`)

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

AI_BASE_URL=https://your-endpoint/v1     # OpenAI-compatible; /chat/completions is appended
AI_API_KEY=...                           # stays server-side, never sent to the browser
AI_MODEL_ID=your-model

APP_SECRET=replace-with-32+-random-bytes # encrypts refresh tokens + signs the session cookie
DATABASE_URL=file:./dev.db
```

Generate a strong `APP_SECRET`, e.g.
`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.

## Google Cloud Console setup

1. **APIs & Services → Library**: enable **YouTube Data API v3** and **YouTube Analytics API**.
2. **Credentials → Create credentials → OAuth client ID → Web application**:
   - **Authorized JavaScript origins:** `http://localhost:3000`
   - **Authorized redirect URIs:** `http://localhost:3000/api/auth/google/callback`
   - Copy the **Client ID** and **Client secret** into `.env.local`.
3. **OAuth consent screen** (External, Testing mode):
   - Scopes: `openid`, `email`, `profile`,
     `https://www.googleapis.com/auth/youtube.readonly`,
     `https://www.googleapis.com/auth/yt-analytics.readonly`.
   - Add your Google account under **Test users**. (Sensitive scopes work for test users
     without Google verification; verification is only needed to go public.)

Sign in at `http://localhost:3000` → "Sign in with Google" → consent → you land on `/feed`.

## The five tabs

- **New Chat** — streaming AI chat with your channel context. Threads persist: the History column lists saved chats, reopens them with their messages, and deletes chats you no longer need.
- **Feed** — Reels/Shorts-style vertical scroll of AI recommendations (better title,
  description, tags) with current → projected optimization score per video. Copy-only.
- **Optimize** — pick a video for a deep dive: full rubric breakdown, current vs. AI-suggested
  metadata with Copy buttons, and Regenerate.
- **Research** — enter a topic for AI keyword ideas (estimated interest/competition) and
  title ideas. Estimates are labeled as AI-derived.
- **Competitors** — track channels by URL/@handle and view them. "Suggest" finds similar channels by
taking your own uploads' top keywords, searching YouTube for them, and ranking the channels that recur
in the results.

Your own channel stats are the last 28 days of views and subscribers gained, from the YouTube
Analytics API.

## What is not built

So nobody expects more than the code does today:

- **No write actions on YouTube.** The OAuth scopes are read-only (`youtube.readonly`,
  `yt-analytics.readonly`). The app cannot upload, edit, or schedule a video.
- **No real search volume or competition data.** VidIQ gets those from private datasets. TubeBoost's
  keyword numbers are AI-derived estimates, and the UI says so.
- **No comments, revenue or audience analytics.** From Analytics only views and subscribers gained are
  read.
- **No password login, teams or sharing.** One Google account per session, and the SQLite file is local.
- **No deploy config.** There is no `vercel.json` or Dockerfile. Run it locally, or add hosting yourself
  and set the same variables there.

## How it works / honest metrics

The optimization score is a **deterministic 0–100 rubric** (`src/lib/score/scoreVideo.ts`)
over real YouTube metadata: title, description, tags, chapters, links, hashtags, thumbnail.
The "projected" score after AI suggestions is recomputed through the **same** function, so a
"+18 → 82" jump is real, not model-claimed. VidIQ's proprietary search-volume/SEO numbers
come from private datasets we cannot replicate; our equivalents are transparently derived and
estimates are labeled as such.

Security: the AI API key and YouTube tokens are used only in server routes; refresh tokens are
AES-256-GCM encrypted at rest; the session cookie is httpOnly and HMAC-signed; inputs are
validated with zod; YouTube access is **read-only** (no write-back to YouTube). Endpoints that
spend the owner's AI budget or YouTube quota (chat, research, optimize — forced re-runs get a
stricter bucket — feed, competitor add/suggest, uploads listing) are rate-limited per user with
a sliding window (`src/lib/rateLimit.ts`) and answer `429` with `Retry-After` when exceeded, so
one account or a leaked session cannot loop them and burn the key/quota.

## Scripts

```bash
npm run dev          # dev server
npm run build        # production build (type-checks)
npm start            # run the production build
npm test             # Vitest unit suite
npm run db:migrate   # prisma migrate dev
npm run db:studio    # prisma studio (inspect the database)
```

## Tests

`npm test` covers env validation, crypto round-trip, rate limiting, the score engine + projection, the AI
client (JSON parsing/repair), YouTube parsers, session signing, OAuth URL building, the
ScoreRing component, and the outlier helper.
