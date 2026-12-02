# Aethelia Studio

Aethelia Studio is a Next.js (App Router) AI Software Spec Architect that converts UI screenshots, backend API ideas, database schemas, and messy client-speak into unambiguous, dev-ready technical specifications for coding AI tools.

## Architecture & Features

- **Two-Stage Vision + Reasoner Pipeline (`src/lib/llmRouter.ts`, `src/lib/imageUtils.ts`)**:
  - **Vision Observer**: Compresses pasted/dropped screenshots client-side (`<= 1024px`, `< 450KB`) and inspects layout defects, element alignment, spacing, and visual cues across free multimodal OpenRouter models, caching the resulting Visual DOM Audit on the thread so follow-ups reuse pure text.
  - **Spec Architect Reasoner**: Routes across verified OpenRouter models with per-model timeouts, JSON schema retry-on-malformed fallback, and `TURN-2 LOCK`.
- **Uncertainty Gatekeeper (`src/lib/systemPrompt.ts`)**: Refuses to silently guess on ambiguous visual descriptions or contradictory requirements on Turn 1, asking at most 3 targeted clarifying questions before locking into a structured `final_prompt`.
- **Real-Time SSE Telemetry (`src/app/api/chat/route.ts`)**: Streams live `trace`, `visual_audit`, `result`, and `error` Server-Sent Events (`text/event-stream`) to the Studio UI while also supporting standard JSON mode (`stream: false`).
- **Deterministic Spec Audit (`src/lib/specAudit.ts`)**: Automatically audits every generated `final_prompt` for banned vague adjectives, standard Tailwind breakpoints, explicit `.tsx`/markup details, and structured requirements, with one-click `Copy Prompt`, `Copy Markdown`, and `Download .md`.
- **Full Studio Workspace (`src/components/StudioWorkspace.tsx`)**: Multi-session Spec Archive sidebar in `localStorage`, 3 one-click demo starters, screenshot drag-and-drop / `Ctrl+V` paste, voice typing, stack presets, and optional BYOK (`x-openrouter-key`) key drawer.
- **API Hardening (`src/lib/rateLimit.ts`, `next.config.ts`)**: Per-IP rate limiting (`20 req / 60s`), payload & image validation, HTTP security headers, and self-hosted `.woff2` fonts via `next/font/local`.

## Environment Setup

Copy `.env.example` to `.env.local` and configure your OpenRouter API key:

```bash
cp .env.example .env.local
```

- `OPENROUTER_API_KEY`: Server-side OpenRouter key (never prefix with `NEXT_PUBLIC_`).
- `NEXT_PUBLIC_SITE_URL` *(optional)*: Production URL used for OpenGraph metadata and OpenRouter `HTTP-Referer`.

## Scripts

```bash
npm run dev     # Start local dev server
npm run lint    # Run ESLint
npm run build   # Build production bundle
npm run start   # Start production Node.js server
```

## API Endpoints

- `POST /api/chat`: Accepts `{ messages, stackPreset, imageDataUrl?, stream? }` (optional `x-openrouter-key` header) and streams SSE telemetry or returns JSON `{ type, content, visualAudit, specAudit, trace, usage, remainingRequests, modelUsed, elapsedMs }`.
- `GET /api/health`: Readiness check returning `{ ok, service, configured, textModels, visionModels, timestamp }`.

## Production Deployment

1. Push `main` to GitHub/GitLab.
2. Deploy on Vercel or any Node.js host (`npm run build && npm run start`).
3. Set `OPENROUTER_API_KEY` and `NEXT_PUBLIC_SITE_URL` in environment variables.
4. Verify `GET /api/health` returns `"configured": true`.
