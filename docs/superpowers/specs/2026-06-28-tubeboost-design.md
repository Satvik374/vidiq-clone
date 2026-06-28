# TubeBoost — VidIQ-style YouTube AI Optimizer — Design Spec

**Date:** 2026-06-28
**Status:** Approved (design), pending implementation plan
**Working name:** TubeBoost (rename-able)

## 1. Summary

A web app where YouTubers sign in with Google, connect their YouTube channel (read-only),
and use AI to optimize their Shorts and long-form videos. The AI is **owner-provided** via a
single OpenAI-compatible endpoint (custom BASE URL, API KEY, MODEL ID) configured server-side.
The UI closely mirrors VidIQ: a dark left sidebar with five tabs (New Chat, Feed, Optimize,
Research, Competitors), a light content area, teal/cyan accents, rounded cards, and circular
score rings.

The app derives VidIQ-style metrics honestly from the YouTube Data/Analytics APIs plus a
**deterministic optimization-score rubric** plus the owner's AI — it does not claim to
reproduce VidIQ's proprietary datasets.

## 2. Goals / Non-goals

### Goals
- Google OAuth login that connects the user's YouTube channel (read-only scopes).
- Owner-configured OpenAI-compatible AI proxy; the API key never reaches the browser.
- Five working tabs: New Chat, Feed, Optimize, Research, Competitors.
- A transparent, deterministic optimization score (0–100) that powers Feed + Optimize.
- VidIQ-like look and feel.
- Multi-user: each YouTuber connects their own channel; data persists in SQLite.

### Non-goals (v1, YAGNI)
- Writing changes back to YouTube (titles/descriptions/tags stay copy-only).
- Payments / subscriptions / billing.
- Team or multi-channel-per-user accounts.
- Browser extension, email alerts, mobile app.
- Reproducing VidIQ's exact proprietary "search volume / SEO score" numbers.

## 3. Tech stack

- **Next.js 14 (App Router) + React + TypeScript** — single full-stack app.
- **Tailwind CSS** — styling, VidIQ-like theme.
- **Prisma + SQLite** — file-based DB, no separate server to install.
- **google-auth-library** — OAuth 2.0 + token refresh.
- **googleapis** (or direct REST) — YouTube Data API v3 + YouTube Analytics API.
- **zod** — input validation at API boundaries.
- **Vitest** — unit tests (scorer is built test-first).

## 4. Configuration (owner-provided)

Single gitignored `.env.local` (a committed `.env.example` documents it):

```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback

AI_BASE_URL=https://your-endpoint/v1
AI_API_KEY=...
AI_MODEL_ID=your-model

APP_SECRET=...           # 32+ byte random; encrypts tokens + signs session
DATABASE_URL=file:./dev.db
```

### Google Cloud Console setup (documented in README)
- **Authorized JavaScript origin:** `http://localhost:3000`
- **Authorized redirect URI:** `http://localhost:3000/api/auth/google/callback`
- **OAuth consent screen:** Testing mode; scopes `openid email profile
  https://www.googleapis.com/auth/youtube.readonly
  https://www.googleapis.com/auth/yt-analytics.readonly`; add the owner's Google
  account as a Test User. (Sensitive scopes work for test users without Google
  verification; verification only needed to go public.)

## 5. Architecture

```
Browser (React + Tailwind, VidIQ-style UI)
        │  httpOnly signed session cookie
        ▼
Next.js server routes
   ├── /api/auth/google/{start,callback}, /api/auth/logout
   ├── /api/youtube/{channel,videos,search,competitors}   → YouTube Data/Analytics API (user OAuth token)
   ├── /api/ai/{chat,optimize,research}                    → owner AI endpoint (OpenAI /chat/completions)
   └── /api/{feed,optimize,research,competitors}           → orchestration + caching
        │
        ▼
SQLite via Prisma: users, encrypted refresh tokens, chat threads/messages, cached video scores, competitors
```

Secrets boundary: the AI API key and YouTube tokens are used **only** in server routes;
the browser receives results, never credentials.

## 6. Auth flow (read-only YouTube)

1. User clicks "Sign in with Google" → `/api/auth/google/start` builds the consent URL
   with a CSRF `state` (stored in a short-lived cookie) and the scopes above; redirects to Google.
2. Google redirects to `/api/auth/google/callback?code&state`. Server validates `state`,
   exchanges `code` for access + refresh tokens, fetches the user's profile + channel id.
3. Upsert `User`; store the **AES-256-GCM-encrypted** refresh token in `OAuthToken`.
   Set a signed `httpOnly` session cookie keyed to the user id.
4. YouTube calls use the access token; on expiry the server refreshes silently via
   `google-auth-library`. On unrecoverable 401, prompt re-connect.

## 7. Optimization Score engine (core)

A **pure, deterministic function** `scoreVideo(metadata) -> { score: 0–100, breakdown[] }`,
built test-first. It rewards measurable, checkable signals:

| Category | Signals (examples) | Weight |
|---|---|---|
| Title | length 30–70, contains target keyword, has number/power word, not ALL-CAPS | ~30 |
| Description | ≥200 chars, keyword in first 2 lines, has links, has chapters/timestamps, has hashtags | ~30 |
| Tags | count in healthy band (8–30), relevance to title | ~20 |
| Engagement | curiosity/question in title, CTA in description | ~12 |
| Thumbnail | custom thumbnail present | ~8 |

Optimization flow:
1. Fetch a video's real metadata (YouTube Data API).
2. Compute **current score** via `scoreVideo`.
3. Ask the owner AI for improved title/description/tags (+ reasoning), returned as JSON
   validated by `zod`.
4. Recompute **projected score** by running the AI's suggested metadata through the *same*
   `scoreVideo` function → the "+18 → 82" delta is real, not model-claimed.
5. Cache `{currentScore, suggestion, projectedScore}` in `VideoScore` to avoid re-billing AI
   on every Feed scroll; a "Regenerate" action bypasses cache.

## 8. The five tabs

Shell: dark sidebar (logo, the five tabs, "Recent chats" list, channel card at bottom) +
light content area that swaps per tab. Teal/cyan accent, rounded cards, circular score rings.

- **New Chat** — ChatGPT-style streaming chat (SSE) with the owner AI, given the connected
  channel's recent videos + stats as context. New threads persist; "Recent chats" lists them
  in the sidebar. If YouTube isn't connected yet, this view prompts the connect flow.
- **Feed** — full-height **Shorts/Reels-style vertical scroll**. One card per user video:
  thumbnail, current score ring, AI's improved title/description/tags, and projected score
  jump; per-suggestion **Copy** buttons. Scroll/swipe advances to the next video. Read-only
  (copy, not apply).
- **Optimize** — grid of the user's videos → pick one → deep-dive page: full rubric breakdown,
  current vs. AI-suggested metadata side by side, **Regenerate**.
- **Research** — enter a topic → keyword ideas with **estimated** interest/competition (derived
  from YouTube search result signals + AI) and AI-scored title ideas. Estimates labeled as such.
- **Competitors** — add competitor channels by URL/handle → comparison table (subs, views,
  upload cadence) + recent **outlier** videos (views vs. that channel's recent average).

### Shell wireframe
```
┌───────────────┬──────────────────────────────────────────────┐
│  ▣ TubeBoost  │   [ context bar ]                  [channel ▼] │
│  + New Chat   │                                                │
│  ◫ Feed       │              MAIN CONTENT (per tab)            │
│  ⚡ Optimize   │                                                │
│  🔍 Research   │                                                │
│  👥 Competitors│                                                │
│  ── Recent ── │                                                │
│  [channel pic]│                                                │
└───────────────┴──────────────────────────────────────────────┘
```

## 9. Data model (Prisma)

```
User        (id, googleId unique, email, name, image, channelId, createdAt)
OAuthToken  (id, userId unique, encryptedRefreshToken, scope, accessTokenExpiry)
ChatThread  (id, userId, title, createdAt, updatedAt)
ChatMessage (id, threadId, role[user|assistant|system], content, createdAt)
VideoScore  (id, userId, videoId, currentScore, suggestionJson, projectedScore, cachedAt)
Competitor  (id, userId, channelId, title, thumbnail, addedAt)  // unique(userId, channelId)
```

## 10. AI proxy

A `lib/ai` module speaks OpenAI `POST {AI_BASE_URL}/chat/completions` with `AI_MODEL_ID`
and bearer `AI_API_KEY`:
- **Chat**: `stream: true`, tokens relayed to the browser via SSE.
- **Optimize / Research**: non-streaming, JSON-structured output validated by `zod`;
  on malformed output, one repair retry, then a friendly error.
Single chokepoint so swapping providers later touches one file.

## 11. Honesty about VidIQ parity

VidIQ's exact search-volume/SEO numbers come from private datasets we cannot replicate. Our
equivalents are transparently derived (YouTube Data API signals + deterministic rubric + AI)
and estimates are labeled. The experience and UI match VidIQ closely; the proprietary numbers
are approximated honestly rather than faked.

## 12. Project structure (files < 500 lines; nothing app-code at repo root)

```
.env.example
prisma/schema.prisma
src/
  app/
    layout.tsx, page.tsx, login/page.tsx
    (app)/layout.tsx                      # sidebar shell, auth guard
    (app)/{chat,feed,optimize,research,competitors}/page.tsx
    api/auth/google/{start,callback}/route.ts
    api/auth/logout/route.ts
    api/ai/{chat,optimize,research}/route.ts
    api/youtube/{channel,videos,search,competitors}/route.ts
    api/{feed,optimize,research,competitors}/route.ts
  components/  # Sidebar, ScoreRing, VideoCard, FeedCard, ChatPanel, etc.
  lib/
    auth/{session.ts,oauth.ts,crypto.ts}
    ai/{client.ts,prompts.ts}
    youtube/{data.ts,analytics.ts}
    score/scoreVideo.ts
    db.ts
  types/
```

## 13. Security · error handling · testing

- **Security:** AI key + tokens server-only; refresh tokens AES-256-GCM encrypted at rest;
  `httpOnly` signed session; OAuth `state`; `zod` validation at every API boundary;
  `.env.local` gitignored.
- **Errors:** missing/invalid AI config, YouTube quota, expired token → clear friendly UI
  messages, no silent failures; auto token-refresh on 401; AI JSON repair retry.
- **Testing:** Vitest unit tests for `scoreVideo` (test-first) and score projection; mocked
  AI client tests; manual verification checklist for OAuth + each tab.

## 14. Open follow-ups (post-v1)

Write-back to YouTube (needs `youtube.force-ssl` + Google verification), real trend data
sources, multi-channel support, deployment config.
