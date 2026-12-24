# Coșul Inteligent developer handoff

The priority is reliable, fully automated weekly grocery data for Bucharest. Preserve the Romanian UI, price comparison, basket optimizer and shopping lists. Use official APIs, structured data and public catalog assets first. Avoid manual weekly uploads and headless browser scraping. Keep the free extraction path working without Vision keys.

Start with [AGENTS.md](AGENTS.md) and [README.md](README.md). Before editing code, read the relevant installed Next.js guide under `node_modules/next/dist/docs/`. Follow the project's upgrade reminders. The app uses Next.js 16 App Router, TypeScript, Tailwind, Drizzle and SQLite.

## Last verified state

Application commit [5ffdf9d](https://github.com/Dima-Marius/ro-shopping-crawler/commit/5ffdf9d5eff33f0e4bea41461489a66239bcc96b) on `main`. On **24 December 2026** the local runtime reached retailer servers and imported **19 active offers across 5 of 7 chains** without paid APIs. The browser showed the same totals. The previous cloud environment had restricted outbound access. Check connectivity from the actual deployment environment.

Only **10 of 25 ingredients** had active prices. At two servings, **1 of 15 recipes** had a complete basket. The omelet cost 56.96 lei in whole packages from Lidl and Auchan. The 175 simulated offers contributed zero prices. All 32 automated tests, type checking and production build passed. The full live test exited 1 because two retailers had no verified active offers. Weekly rollover was tested with a simulated clock. Consecutive real releases remain unverified.

## Retailer evidence and open issues

See [the dated verification report](docs/live-verification.md) for individual products, quantities, original prices, deal prices, validity windows and source links. These counts are historical. Recheck the latest publications before changing parsers.

| Retailer | Active | Working path and remaining risk |
| --- | ---: | --- |
| Lidl | 2 | Official [v4 overview](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) → national weekly entry → `flyerJson` → PDF text. The products array was empty. Page 58 telemea was 400 g at 10.99 lei on Dec 23–24 only. Check facing-page dates. The next flyer yielded no eligible discounts. |
| Kaufland | 8 | Weekly catalog HTML exposes the official PDF. Pages 16–17 used Dec 23–29 despite the cover ending Dec 27. Preserve page overrides and exclude card prices. |
| Penny | 2 | Follow the weekly national category and pagination. Resolve visible product slugs in Nuxt JSON. Ignore loyalty and multibuy deals. Generic PDF discovery previously selected an accessibility document. |
| Profi | 0 | The [magazine hub](https://www.profi.ro/reviste-ro/), Super magazine and promotions pages returned HTTP 403 with an interactive challenge. No usable automated source verified. Look for an official public feed or publisher asset. Leave the failure visible if access remains blocked. |
| Mega Image | 0 | Publitas PDF yielded one future offer. Président telemea, 350 g at 16.79 lei, was valid Dec 28, 2026 through Jan 3, 2027. Verify activation and expiry. Connect badges can be graphical and absent from extracted text. |
| Carrefour | 1 | Filter `allCatalogues` for Bucharest Hyper food catalogs, then read Publitas `spreads.json`. Interleaved columns limit coverage. Require unambiguous product and price associations. |
| Auchan | 6 | Digital Catalogue manifest and per-page JSON word coordinates. The reader handles a two-column template. Check page versions, column boundaries and validity headers when layouts change. |

## Run and verify

Use Node.js 24 LTS and npm from the repository root. Check `git status` first. Use `npm ci` on a fresh checkout. The default database is `cosul.sqlite` and is ignored by Git. Set `DB_FILE` in the shell before seed, sync and server startup to use another file. Leave `GEMINI_API_KEY` and `OPENAI_API_KEY` unset for free runs, including in `.env` and `.env.local`. Configured providers can incur charges during live tests.

```sh
npm ci
npm run seed
npm test
npm run typecheck
npm run test:live -- Lidl
npm run test:live
npm run sync
npm run dev
```

- Seed preserves imported offers and configured sources. The UI can display demo data when no real offers are active. Use `feed({ allowDemo: false })` for coverage calculations.
- `scripts/live.ts` copies only the source registry into in-memory SQLite. A pass requires fresh, active, published offers with page references and a successful run. Future, review, cached and demo rows cannot satisfy it.
- `scripts/sync.ts` writes to disk. Both commands can exit 1 if any selected retailer fails or lacks active prices. Inspect each result. Successful imports persist even when another chain fails. Repeat `npm run sync -- Lidl` to check deduplication. Quote multiword names, for example `npm run test:live -- "Mega Image"`.
- Open [the app](http://127.0.0.1:3000/) and check `/retete/omleta`, `/lista` and `/admin/sync`. A local production server was previously started on port 3000. Check whether it is still running before starting another. For production verification, stop the development server, run `npm run build`, then `npm start -- -H 127.0.0.1`.

## Code map

- `src/lib/catalog.ts`, `recipes.ts` and `pricing/index.ts` define ingredients, recipes and optimization across single stores and pairs. Prices use integer bani. Quantities use grams, milliliters or pieces. Kilogram offers are modeled as fixed packages.
- `src/lib/db.ts` owns SQLite tables, default URLs, feed selection, expiry and dashboard history. Persisted source settings survive changes to defaults. Inspect the registry when a local run differs from a fresh checkout.
- Under `src/lib/sync/`, `discovery.ts` handles Lidl and generic sources, `retailers.ts` handles retailer hubs and structured prices, and `auchan.ts` handles Digital Catalogue. `http.ts` checks HTTPS hosts and redirects. `manifest.ts` handles dates and catalog metadata.
- `pdf-text.ts` reads PDF labels and coordinates. `prices.ts` matches canonical variants and validates units, reductions, dates and provenance. `vision.ts` contains normalization and optional paid extraction.
- `src/lib/sync/index.ts` coordinates per-store leases, discovery, extraction, transactional writes and run status. A correction at an unchanged URL with identical metadata may evade deduplication. Check this before assuming a parser change will reprocess an existing catalog.
- `tests/retailers.test.ts` covers parser fixtures. `tests/weekly.test.ts` covers retries and rollover. Other tests cover synchronization, pricing and cron authorization.

## Scheduling and deployment

`src/instrumentation.ts` starts `src/lib/sync/scheduler.ts`. At 07:00 Europe/Bucharest the server checks Lidl on Monday, Kaufland/Penny/Carrefour on Wednesday and Mega Image/Profi/Auchan on Thursday. Without Vision keys, official sources lacking active coverage also retry daily at 07:00. Expired offers archive at midnight.

Keep the Node server running with writable persistent SQLite storage. External scheduling uses `LOCAL_CRON=0`, `CRON_SECRET` and an authenticated GET to `/api/cron/sync-catalogs?scheduled=1` with a Bearer token. Omitting the query runs all stores. The cron secret protects only that route. Keep admin access private until the UI and server actions are protected. A GitHub push alone does not run the scheduler.

## Next development priorities

1. **Establish today's baseline.** Run the isolated Lidl test first, then all seven. Compare prices, pack sizes, dates and purchase conditions against the linked pages. Record a new dated report and separate network failures, parser misses and genuinely ineligible offers.
2. **Prove weekly continuity.** Track at least two consecutive real catalog releases on persistent storage. Verify a repeated sync produces no duplicates, future offers activate on schedule, expired rows disappear and failed stores retry. Investigate stale hashes and missed runs during downtime.
3. **Resolve Profi and Mega Image.** Find an accessible, authorized Profi source. For Mega Image verify the next unrestricted offer against its printed period and add tests for loyalty-only layouts. Never count an accessible catalog alone as success.
4. **Increase usable recipe coverage.** Measure missing ingredients per recipe. Extend readers for common verified layouts, starting with Carrefour and Lidl. Add positive and negative fixtures for each change. Keep exact variant, quantity and discount checks. Report active stores, distinct ingredients and complete two-serving recipes alongside the offer count.
5. **Validate and publish.** Run automated tests, type checking, production build and live checks. Report failures explicitly. Keep SQLite files, credentials, downloaded catalogs and build artifacts out of Git.
