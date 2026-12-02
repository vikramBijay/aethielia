# Aethelia

Aethelia is a Next.js (App Router) frontend prompt architect that turns unstructured UI/layout requests into unambiguous, dev-ready technical specifications for coding AI tools.

## Features

- **Uncertainty Gatekeeper (`src/lib/systemPrompt.ts`)**: Forces targeted clarifying questions when visual directions or stack details are ambiguous on the first turn, then locks into a strict JSON technical spec (`question` or `final_prompt`).
- **Multi-Model OpenRouter Router (`src/lib/llmRouter.ts`)**: Automatic fallback across free OpenRouter models with per-model timeouts (`12s`), total budget guard, and auth fail-fast.
- **API Hardening (`src/app/api/chat/route.ts`, `src/lib/rateLimit.ts`)**: Per-IP sliding-window rate limiting (`20 req / 60s`), payload bounds validation, context-window trimming, and strict JSON output extraction.
- **Production Chat UI (`src/components/ChatBox.tsx`)**: Local session persistence, `NEW` spec reset, stack preset selector (`Auto`, `Next.js + TW`, `React + TW`), live token/rate-limit bar, voice typing, and one-click copy.
- **Self-Hosted Fonts (`src/app/fonts/`)**: Local `.woff2` font files via `next/font/local` for deterministic offline/CI builds.

## Environment Setup

Copy `.env.example` to `.env.local` and configure your OpenRouter API key:

```bash
cp .env.example .env.local
```

Required variable:
- `OPENROUTER_API_KEY`: Server-side OpenRouter key (never prefix with `NEXT_PUBLIC_`).

Optional variable:
- `NEXT_PUBLIC_SITE_URL`: Production origin sent in the `HTTP-Referer` header to OpenRouter (automatically falls back to `VERCEL_URL` or `http://localhost:3000`).

## Scripts

```bash
npm run dev     # Start local dev server
npm run lint    # Run ESLint
npm run build   # Build production bundle
npm run start   # Start production Node.js server
```

## API Endpoints

- `POST /api/chat`: Accepts `{ messages, stackPreset }` and returns `{ type, content, usage, remainingRequests, modelUsed }`.
- `GET /api/health`: Lightweight readiness check returning `{ ok, service, configured, timestamp }`.

## Production Deployment

1. Push the repository to GitHub/GitLab.
2. Import into Vercel (or run `npm run build && npm run start` on any Node.js host).
3. Add `OPENROUTER_API_KEY` (and optionally `NEXT_PUBLIC_SITE_URL`) in your hosting environment settings.
4. Verify `/api/health` returns `"configured": true` after deployment.
