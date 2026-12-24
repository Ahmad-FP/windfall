# Windfall: Build Break, Week 2

Deadline: Sunday, December 27, 2026 at 11:59 PM PT. Submit at `buildbreak.sh/submit`.

## What we are building

Windfall helps anyone check if they are overpaying on a real bill, estimate, or recurring charge. Drop a photo or screenshot of a bill, speak it out loud, or describe it, attach your location (typed, GPS, or dropped pin on a map), and Windfall audits the bill math, searches real nearby businesses with Google ratings and reviews, checks live provider pricing pages, and throws out any price or quote it cannot verify verbatim in plain code.

## Core code invariants

1. Every bill line item quotes verbatim text from the uploaded/OCR/spoken input; plain code sums line items against the stated total to catch hidden fees or math errors.
2. Every alternative price shown as `VERIFIED PRICE` must match a verbatim quote verified in code against the live scraped page or review snippet. Shops without published prices are stamped `CALL TO CONFIRM`, never guessed.
3. Promo rates that jump after an introductory period are calculated over a full 12-month horizon in plain code.
4. Thin review counts (< 15 Google reviews) are flagged explicitly so a 5.0-star shop with 2 reviews does not outrank an established 4.8-star gem.
5. All personal details (emails, phone numbers, account numbers, street addresses) are scrubbed in the browser before any Sentry error report leaves the device.

## Partner stack ($0)

- **Convex:** reactive multi-stage pipeline, `@convex-dev/static-hosting`, `@convex-dev/rate-limiter`, file storage, shareable live audit URLs.
- **Daytona:** ephemeral CPU sandboxes from a pre-warmed snapshot running RapidOCR (`PP-OCRv6` ONNX) on uploaded bill photos for independent OCR verification ($200+ free credit).
- **AssemblyAI:** real-time streaming speech-to-text via short-lived server-minted tokens ($50 free credit).
- **Treg:** live Google Maps local business search, coordinates, ratings, review counts, and contact info (`treg.google.serp.maps:flash`, hard-capped per call, $1 free credit).
- **Firecrawl:** live `/v2/search` and `/v2/scrape` for published provider pricing and policy terms (1,000 free credits/month).
- **Anchor Browser:** live stealth Chromium fallback for JS-heavy or bot-guarded pricing pages ($100 participant credit).
- **Sentry:** PII-scrubbed frontend error and pipeline monitoring (free Developer plan).
- **Gemini Free Tier (`gemini-3.5-flash-lite` with `gemini-3-flash-preview` fallback):** vision OCR on bill screenshots/photos and structured extraction, always checked by deterministic code.

## Phases

1. Scaffold Vite + React + Convex (`static-hosting`, `rate-limiter`), verify all partner keys live, set hard daily usage caps.
2. Build deterministic verification engine (`convex/lib/verify.ts`), 30-case accuracy set + 10 adversarial attack tests, and Vitest suite.
3. Build live Convex pipeline (`Treg` + `Firecrawl` + `Anchor Browser` + `AssemblyAI` + `Gemini` vision/text) and verify against real live bills.
4. Build tactile 3-page UI (`Home`, `Audit`, `Verify`) with interactive Leaflet map pinpoint picker, live results map, live voice bar, and image upload.
5. Run accuracy & red-team benchmarks, capture real unedited showcase audit, record 60-second demo video + README GIFs, deploy live to Convex static hosting, and publish public GitHub repo.
