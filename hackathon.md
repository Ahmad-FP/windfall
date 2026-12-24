# Hackathon log

- **Project:** Windfall
- **Event:** Build Break
- **What it does:** Audits bills, quotes, and recurring charges from photos, voice, or text, finds nearby businesses and live pricing pages, and verifies every line item and price quote verbatim in plain code.
- **Live app:** https://hidden-crane-985.convex.site
- **Repo:** https://github.com/Ahmad-FP/windfall
- **Frontend:** Convex static hosting
- **Convex deployment:** https://hidden-crane-985.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/rate-limiter
- **Partner stack:** convex, firecrawl, daytona, treg, assemblyai, sentry, anchorbrowser
- **Convex features:** schema, tables, indexes, queries, mutations, actions, HTTP actions, scheduled functions, file storage, realtime queries, registered components
- **Auth:** none
- **AI models:** gemini-3.5-flash-lite, gemini-3-flash-preview, gemini-3.5-flash
- **Started:** 2026-12-24T15:50:17Z
- **Last updated:** 2026-12-24T17:04:51Z

## Partner evidence

- **Convex:** schema, reactive queries, mutations, Node actions, HTTP static routing, file storage, `@convex-dev/static-hosting`, `@convex-dev/rate-limiter` (`convex/schema.ts`, `convex/convex.config.ts`, `convex/audits.ts`, `convex/pipeline.ts`, `convex/http.ts`, `convex/staticHosting.ts`)
- **Firecrawl:** live `/v2/search` and `/v2/scrape` for competitor pricing pages and custom URL checks (`convex/lib/providers.ts`, `convex/pipeline.ts`)
- **Daytona:** ephemeral CPU sandboxes built from the pre-warmed `windfall-ppocr-v2` snapshot running RapidOCR (`PP-OCRv6` ONNX) on uploaded bill photos for independent OCR verification (`convex/lib/daytonaOcr.ts`, `scripts/daytona_ocr.py`, `scripts/build-daytona-ocr-snapshot.mjs`, `convex/pipeline.ts`)
- **Treg:** live Google Maps local business search (`treg.google.serp.maps:flash`, cost-capped via `X-Treg-Route-Max-Cost`) returning nearby shops, coordinates, star ratings, review counts, phones, and websites (`convex/lib/providers.ts`, `convex/pipeline.ts`)
- **AssemblyAI:** real-time v3 streaming speech-to-text via short-lived server-minted tokens and browser AudioWorklet PCM16 streaming (`convex/voice.ts`, `src/lib/voice.ts`, `public/pcm-worklet.js`)
- **Sentry:** frontend error capture with client-side PII scrubbing in `beforeSend` (`src/lib/sentry.ts`, `src/lib/scrub.ts`, `src/main.tsx`)
- **Anchor Browser:** stealth Chromium session fallback when direct scraping is blocked, with guaranteed session cleanup (`convex/lib/providers.ts`, `convex/pipeline.ts`)

## Log

### 2026-12-24 - 7fbf8f7
Built and deployed Windfall for Build Break Week 2. Users describe a bill by text, AssemblyAI live voice transcription, or uploaded photo, attach a location via city input, GPS, or an interactive Leaflet map pin, and receive a receipt math check alongside nearby Google Maps businesses from Treg and live competitor pricing pages from Firecrawl and Anchor Browser. Plain TypeScript (`convex/lib/verify.ts`) verifies every bill quote, line-item total, competitor price quote, 12-month promo cliff, and review credibility tier, scoring 30/30 on the committed accuracy benchmark (vs. 12/30 naive extractor) and blocking 10/10 adversarial attacks (`convex/lib/accuracySet.ts`, `tests/verify.test.ts`, `tests/accuracy.test.ts`, `scripts/accuracy.mjs`). Deployed backend and static frontend to Convex production (`https://hidden-crane-985.convex.site`) with `@convex-dev/rate-limiter` usage caps and verified live audits on production (`convex/schema.ts`, `convex/audits.ts`, `convex/pipeline.ts`, `convex/voice.ts`, `src/pages/Home.tsx`, `src/pages/AuditPage.tsx`, `src/pages/VerifyPage.tsx`).

### 2026-12-24 - fbe463b
Added independent sandboxed OCR for uploaded bill photos using Daytona (`@daytona/sdk`) and RapidOCR (`PP-OCRv6` ONNX) pre-warmed into the `windfall-ppocr-v2` snapshot, verifying Gemini's extracted line items against Daytona's ground-truth OCR transcript and surfacing a `Daytona PPOCRV6` badge on the receipt card (`convex/lib/daytonaOcr.ts`, `convex/pipeline.ts`, `convex/schema.ts`, `scripts/daytona_ocr.py`, `scripts/build-daytona-ocr-snapshot.mjs`, `src/components/ReceiptAuditCard.tsx`). Added global daily rate caps for image OCR (40/day) and custom URL checks (60/day) in `convex/audits.ts`, tightened the homepage subcopy (`src/pages/Home.tsx`), and verified a live image upload on production (`d42nx74v`, 99% OCR confidence, $30 addition error caught).

### 2026-12-24 - 18155d4
Overhauled the frontend UI and consumer copy, replacing the card-heavy layout with a split-pane interactive topographic map on Home and local audits (`src/components/HomeBlueprintMap.tsx`, `src/components/ResultsMap.tsx`, `src/components/MapPinModal.tsx`), a horizontal price scale on priced audits (`src/components/PriceAxis.tsx`), standard icon controls for photo, voice, GPS, and submission (`src/components/OmniBar.tsx`), a bespoke SVG brand mark and caliper diagram (`public/windfall.svg`, `src/components/art/VerifyDiagram.tsx`), and structured plan terms extraction in the Convex pipeline (`convex/schema.ts`, `convex/lib/types.ts`, `convex/pipeline.ts`). Removed leaked internal jargon from user screens, tucked the live client-side 40-case verification suite into a disclosure on `/verify` (`src/pages/VerifyPage.tsx`, `src/lib/liveBenchmark.ts`), redeployed backend and static frontend to `https://hidden-crane-985.convex.site`, and refreshed production screenshots (`docs/`).
