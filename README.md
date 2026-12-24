# Windfall

**Find hidden gems, better prices.**

Live app: [https://hidden-crane-985.convex.site](https://hidden-crane-985.convex.site)

Windfall checks bills, repair quotes, and recurring charges against nearby businesses and live published rates. Attach a receipt photo, speak what you paid, or type a summary, set your location by city, GPS, or clicking the map, and Windfall checks the line-item math, finds local shops with Google ratings, scrapes current provider pricing pages, and discards any price it cannot match verbatim in code.

![Windfall home page with bill composer and interactive map](docs/windfall-home.png)

## Live recorded examples

- **Uploaded bill photo audited via Daytona PP-OCRv6:** [Brake estimate PNG audited live with zero typed text](https://hidden-crane-985.convex.site/audit/d42nx74v). Read independently by PP-OCRv6 inside an ephemeral Daytona CPU sandbox (99% avg confidence), caught the $30.00 overcharge ($728.00 billed vs $698.00 in line items) and $38.00 shop supplies fee, and mapped 8 Austin brake shops.
- **National recurring bill (with promo-cliff catch):** [AT&T $92/mo wireless bill audited live](https://hidden-crane-985.convex.site/audit/7ckru4rn). Shows published rates for US Mobile ($16.61/mo, 18 mo prepaid) and Visible ($19.00/mo, 1 yr rate), calculates Mint Mobile's true 12-month average ($26.25/mo vs the $15.00 teaser rate), and drops unverified guesses.
- **Local service quote (with Google Maps and fee check):** [Austin $680 brake quote audited live](https://hidden-crane-985.convex.site/audit/8wepjbbf). Flags the $35.00 shop supplies fee, plots 8 nearby Austin shops with ratings and review counts (including Brakes To Go at 4.9 across 1,698 reviews), and provides a copyable call script because local brake shops do not post fixed rotor prices online.

![Windfall audited wireless bill with price scale, source quotes, and promo-cliff average](docs/windfall-wireless-audit.png)

![Windfall Daytona PP-OCRv6 image audit catching a $30 overcharge alongside an interactive Austin map](docs/windfall-ocr-audit.png)

## How Windfall checks itself

AI models extract bill text and propose candidate pricing quotes, then deterministic TypeScript in [`convex/lib/verify.ts`](convex/lib/verify.ts) gates every number before it reaches the UI:

1. **Independent Daytona PP-OCRv6 and verbatim check:** Uploaded bill photos are read first by PP-OCRv6 (`rapidocr` + ONNX Runtime) inside an ephemeral Daytona CPU sandbox ([`convex/lib/daytonaOcr.ts`](convex/lib/daytonaOcr.ts), [`scripts/daytona_ocr.py`](scripts/daytona_ocr.py)) so Gemini cannot grade its own OCR. Plain code verifies every extracted line verbatim against that transcript, sums line items against the stated total to catch math discrepancies, and flags suspicious surcharges (shop supplies, resort fees, junk fees, duplicates).
2. **Verbatim live price check:** Every published price shown requires an exact verbatim quote found in the live scraped page containing the claimed dollar figure. Any price the model guesses or rounds is discarded.
3. **Promo-cliff 12-month math:** Introductory rates such as "$15/mo for 3 months then $30/mo" are averaged over 12 months in code and displayed as the headline monthly cost with the teaser rate struck through.
4. **Review credibility:** Local businesses with fewer than 15 Google reviews are flagged clearly and weighted with a Bayesian prior so a 5.0-star listing with 2 reviews does not outrank an established 4.8-star shop with 400 reviews.
5. **Client-side PII scrubbing:** Emails, phone numbers, street addresses, and 8+ digit account numbers are stripped in the browser before any Sentry error payload leaves the device ([`src/lib/scrub.ts`](src/lib/scrub.ts)).

## Measured accuracy and red-team results

Run `npm run accuracy` (or `npm test`) to reproduce these numbers offline against the 30 fixed bill-and-source cases and 10 adversarial attacks committed in [`convex/lib/accuracySet.ts`](convex/lib/accuracySet.ts):

| Metric | Windfall verifier | Naive unverified extractor |
| --- | --- | --- |
| Accuracy suite (all checks) | 30/30 (100%) | 12/30 (40%) |
| Bill math check | 30/30 (100%) | 29/30 (97%) |
| Price quote verification | 30/30 (100%) | 26/30 (87%) |
| Promo and cycle savings | 30/30 (100%) | 21/30 (70%) |
| Review credibility tier | 30/30 (100%) | 20/30 (67%) |
| Prompt injection detection | 30/30 (100%) | 28/30 (93%) |
| Adversarial attacks blocked | 10/10 (100%) | 0/10 (0%) |

The 10 adversarial traps include prompt-injected invoices attempting to hide overcharges, prompt-injected competitor landing pages, fabricated AI prices absent from the scraped page, off-by-$47.20 addition errors, teaser promo cliffs, duplicate medical charges, 2-review 5-star shops, annual vs. monthly cycle tricks, PII leaks, and 2-character quote bypasses.

## Partner stack

| Partner | What Windfall uses it for | Evidence in repo |
| --- | --- | --- |
| **Convex** | Reactive multi-stage audit pipeline, schema, file storage for bill photos, `@convex-dev/static-hosting`, `@convex-dev/rate-limiter` (60/day global audits, 40/day image OCR, 8/hr per client, 120/day voice tokens, 60/day custom URL checks), and shareable live audit URLs. | [`convex/schema.ts`](convex/schema.ts), [`convex/convex.config.ts`](convex/convex.config.ts), [`convex/audits.ts`](convex/audits.ts), [`convex/pipeline.ts`](convex/pipeline.ts), [`convex/staticHosting.ts`](convex/staticHosting.ts) |
| **Daytona** | Isolated CPU sandboxes built from a pre-warmed `windfall-ppocr-v2` snapshot running RapidOCR (`PP-OCRv6` ONNX) on uploaded bill photos so Gemini's extraction is verified against independent ground-truth OCR. | [`convex/lib/daytonaOcr.ts`](convex/lib/daytonaOcr.ts), [`scripts/daytona_ocr.py`](scripts/daytona_ocr.py), [`scripts/build-daytona-ocr-snapshot.mjs`](scripts/build-daytona-ocr-snapshot.mjs), [`convex/pipeline.ts`](convex/pipeline.ts) |
| **AssemblyAI** | Real-time v3 streaming speech-to-text from the browser microphone using 60-second tokens minted server-side. | [`convex/voice.ts`](convex/voice.ts), [`src/lib/voice.ts`](src/lib/voice.ts), [`public/pcm-worklet.js`](public/pcm-worklet.js) |
| **Treg** | Live Google Maps search returning real nearby shops, addresses, coordinates, star ratings, review counts, phones, and websites (`treg.google.serp.maps:flash`, hard-capped at `$0.01`/call via `X-Treg-Route-Max-Cost`). | [`convex/lib/providers.ts`](convex/lib/providers.ts), [`convex/pipeline.ts`](convex/pipeline.ts) |
| **Firecrawl** | Live `/v2/search` and `/v2/scrape` to fetch official provider pricing pages and verify custom user-pasted competitor URLs. | [`convex/lib/providers.ts`](convex/lib/providers.ts), [`convex/pipeline.ts`](convex/pipeline.ts) |
| **Anchor Browser** | Stealth remote Chromium fallback when a shop or provider pricing page blocks plain scraping, always closing its session in a `finally` block. | [`convex/lib/providers.ts`](convex/lib/providers.ts), [`convex/pipeline.ts`](convex/pipeline.ts) |
| **Sentry** | Frontend error monitoring with custom `beforeSend` PII scrubbing so raw bills, emails, phones, and account numbers never leave the browser. | [`src/lib/sentry.ts`](src/lib/sentry.ts), [`src/lib/scrub.ts`](src/lib/scrub.ts), [`src/main.tsx`](src/main.tsx) |

Extraction and bill OCR run on Google Gemini Free Tier (`gemini-3.5-flash-lite` with `gemini-3-flash-preview` and `gemini-3.5-flash` fallback) inside [`convex/lib/providers.ts`](convex/lib/providers.ts). Interactive map pinpointing and results plotting use Leaflet with Esri World Topo tiles and Nominatim geocoding ([`src/components/HomeBlueprintMap.tsx`](src/components/HomeBlueprintMap.tsx), [`src/components/MapPinModal.tsx`](src/components/MapPinModal.tsx), [`src/components/ResultsMap.tsx`](src/components/ResultsMap.tsx)).

## Closest existing tools

- **Billshark, Trim, and Rocket Money:** Negotiate recurring utility or telecom bills for a percentage of savings, usually requiring bank logins and waiting days. Windfall requires no sign-in, handles one-off local quotes (auto repair, dental, plumbing) alongside recurring bills, and shows verifiable sources in seconds.
- **Google Maps and Yelp:** Great for discovering nearby businesses and star ratings, but they do not check your bill math, flag add-on fees, extract published competitor rates, or calculate 12-month promo-cliff savings.
- **ChatGPT, Claude, or Perplexity browsing:** Can read a bill and search the web, but they routinely invent or round prices, miss teaser promo step-ups, and trust unverified blog averages. Windfall separates AI extraction from deterministic code verification and drops any number it cannot prove verbatim.

## What Windfall cannot do yet

- Many local mechanics, plumbers, and clinics do not publish fixed service prices online. When no verified price appears on a live page, Windfall surfaces real Google ratings, distances, and a copyable call script instead of guessing.
- Some retail and travel sites block automated browsers or put fees behind a login wall. Users can paste any competitor URL directly on an audit page to run a live single-page check.
- Public demo runs share a strict Convex rate limit (60 live audits per day, 40 image OCR runs per day, 8 audits per client per hour, 120 voice tokens per day, 60 custom URL checks per day) so the deployment stays within free partner credits.
- Bill images are stored in Convex file storage only to execute the audit and display the original receipt drawer. Avoid uploading sensitive identity or medical ID documents.

## Local development

```bash
npm install
cp .env.example .env.local
# Fill in GEMINI_API_KEY, ASSEMBLYAI_API_KEY, FIRECRAWL_API_KEY,
# ANCHORBROWSER_API_KEY, TREG_TOKEN, DAYTONA_API_KEY, and optional VITE_SENTRY_DSN.

npx convex dev
npm run dev
```

Run tests and benchmarks:

```bash
npm run typecheck
npm test
npm run accuracy
```

Deploy to Convex production and static hosting:

```bash
npx convex deploy -y
npm run deploy:static
```
