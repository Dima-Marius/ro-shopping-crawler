# Early Bird developer handoff

The priority is reliable, fully automated weekly grocery data for Bucharest. Preserve the Romanian UI, price comparison, basket optimizer and shopping lists. Use official APIs, structured data and public catalog assets first. Avoid manual weekly uploads and headless browser scraping. Keep the free extraction path working without Vision keys.

Start with [AGENTS.md](AGENTS.md) and [README.md](README.md). Before editing code, read the relevant installed Next.js guide under `node_modules/next/dist/docs/`. Follow the project's upgrade reminders. The app uses Next.js 16 App Router, TypeScript, Tailwind, Drizzle and SQLite.

## Early Bird interface

The weekly grocery flyer is the visual reference for the app. Use the chicken mark and “Catch the best deals.” in the masthead. Write the shopping interface in Romanian. The display face is Fraunces and the interface face is DM Sans. Both are served locally. Keep the warm paper background, green ink, red savings tags and fine rules between products. The product photos and prices should be easy to scan on the first screen.

- `src/components/page-frame.tsx` contains shared navigation, search and the illustrated title. The sync link is in the footer.
- `src/lib/weekly-selection.ts` orders the first 24 offers by food theme and category diversity, then keeps the remaining offers in discount order. The strict discount sort is available under “Sortare”. “Magazine” controls both store selection and whether to include prices observed today.
- Keep the existing `cosul:list:v1` storage key for backwards compatibility. Items without a recipe match carry their own unit.

## Weekly offers across categories

Start with [the 2 January 2027 report](docs/weekly-offers.md). Weekly extraction accepts any product with a verified pack, price, source and dates. Fixed-price flyer items carry equal price and regular values and display “Preț de catalog”. Only a lower price with a reference price counts as a discount. Carrefour uses local Romanian OCR on horizontal red tags when text columns interleave. The npm dependency includes the language data. A partial OCR run must remain eligible for retry. A nullable ingredient match in `src/lib/recipe-match.ts` serves recipe pricing. Keep the catalog independent of the recipe vocabulary. Unit conversion reads the pack unit directly and supports older saved offers. Offers without a recipe match compare by name, brand and base unit. Undated markdowns have their own homepage toggle and expire at local midnight. The public catalog scope is the priority. Keep recipe selection and shopping lists simple.

## January source changes

Penny also checks the national PDF linked from the official leaflet hub when Nuxt omits prices. The OCR geometry targets a 1500 px render. Check the printed dates against the hub, the card exclusion and the printed unit rate before accepting a new layout. Profi uses the anonymous Flipsnack reader linked from the official magazine page. If the site still returns 403 and the publisher changes the player, verify the next embed on the retailer page. The stored player reference cannot establish dates. Auchan uses a dated Top Deals banner and its matching public VTEX collection when the digital edition is stale. General online prices for the same product URL are suppressed while dated prices are active.

## Historical baseline before removing the ingredient filter

On **24 December 2026** the local run expanded the [initial report](docs/live-verification.md) from 19 to **38 verified, active discounts**. Coverage grew from 10/25 ingredients and 1/15 two-serving recipes to **16/25 and 3/15**. An additional 272 online prices observed that day brought the combined feed to **310 prices, 25/25 ingredients and 15/15 recipes**. Counts exclude demos and paid extraction. The production UI reproduced the CLI results, including the 50.96 lei discounts-only omelet and 30.86 lei estimate with observed prices.

The [expanded report](docs/live-expansion.md) links the 19 additional discounts, all basket totals and rollover evidence. All 42 offline tests, type checking, production build and the three-issue Mega Image replay passed. Two on-disk syncs produced the same totals. All 11 contributing sources reported `Neschimbat` on the second run. Full live and persistent CLI commands exited 1 because five sources had no active verified discounts. Local network access worked. Check connectivity again in the deployment environment.

## Retailer evidence from December 2026

The active column counts dated discounts only. The store registry includes distinct online channels. Recheck publications and stock before changing parsers.

| Retailer | Active | Working path and remaining risk |
| --- | ---: | --- |
| Lidl | 2 | Official [v4 overview](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) → national weekly entry → `flyerJson` → PDF text. The products array was empty. Page 58 telemea was 400 g at 10.99 lei on Dec 23–24 only. Check facing-page dates. The next flyer yielded no eligible discounts. |
| Kaufland | 8 | Weekly catalog HTML exposes the official PDF. Pages 16–17 used Dec 23–29 despite the cover ending Dec 27. Preserve page overrides and exclude card prices. |
| Penny | 2 | Follow the weekly national category and pagination. Resolve visible product slugs in Nuxt JSON. Ignore loyalty and multibuy deals. Generic PDF discovery previously selected an accessibility document. |
| Profi | 0 | The [magazine hub](https://www.profi.ro/reviste-ro/), Super magazine, promotions, feed and sitemap returned interactive HTTP 403 responses. No alternate direct source verified. Keep the error visible. |
| Mega Image | 1 | Publitas PDF and previous issue if the cover still applies. Olympus yogurt in issue 50 ends Dec 27, Président telemea in issue 51 runs Dec 28 through Jan 3. Check printed periods and graphical Connect badges. |
| Carrefour | 1 | Filter `allCatalogues` for Bucharest Hyper food catalogs, then read Publitas `spreads.json`. Interleaved columns limit coverage. Require unambiguous product and price associations. |
| Auchan | 6 | Digital Catalogue manifest and per-page JSON word coordinates. The reader handles a two-column template. Check page versions, column boundaries and validity headers when layouts change. |
| Freshful | 9 | Follow paginated public campaigns with matching product links, campaign code and unit price. Exclude Genius and quantity conditions. |
| Sezamo | 9 | Bucharest search, company 1. Check active sale dates against visible cards. An additional 127 regular prices were observed. |
| Bringo | 0 | 124 observations at Carrefour Orhideea. Check the branch on each card. Generic search can resolve to Iași. |
| Wolt | 0 | 18 observations from [Profi Bd. Timișoara 101](https://wolt.com/ro/rou/bucharest/venue/profi-bd-timisoara-101-bucuresti-3717). Only use this outlet's online price. |
| Auchan online | 0 | Three observations from fresh vegetable categories. Check stock, seller, JSON-LD and displayed rates, including cornichons at 13.99 lei/kg. |
| Froo | 0 | [Frooferta](https://froo.ro/frooferta/) had no eligible fixed discount for the tracked variants. Skip starting prices, app-only deals and bundles. |

## Run and verify

Use Node.js 24 LTS and npm from the repository root. Check `git status` first. Use `npm ci` on a fresh checkout. The default database is `cosul.sqlite` and is ignored by Git. Set `DB_FILE` in the shell before seed, sync and server startup to use another file. Leave `GEMINI_API_KEY` and `OPENAI_API_KEY` unset for free runs, including in `.env` and `.env.local`. Configured providers can incur charges during live tests.

```sh
npm ci
npm run seed
npm test
npm run typecheck
npm run test:live -- Lidl
npm run test:rollover
npm run test:live
npm run sync
npm run dev
```

- Seed preserves imported offers and configured sources. The UI can display demo data when no real offers are active. Use `feed({ allowDemo: false })` for active discounts. Add `includeObserved: true` for the combined feed. The homepage defaults to dated offers when available. Recipes default to the combined feed and support `?reduceri=1` on recipe details. Delivery fees and minimum spends are excluded.
- `scripts/live.ts` copies only the source registry into in-memory SQLite. A pass requires fresh, active, published offers with page references and a successful run. Future, review, cached and demo rows cannot satisfy it.
- `scripts/sync.ts` writes to disk. Both commands exit 1 if any selected source fails or lacks active discounts. Observation-only sources contribute to the combined totals even when that strict check fails. Inspect each result. Successful imports persist even when another chain fails. Repeat `npm run sync -- Lidl` to check deduplication. Quote multiword names, for example `npm run test:live -- "Mega Image"`.
- `npm run test:rollover` replays public Mega Image issues 49–51 of 2026 with a controlled Date and temporary on-disk database. It checks deduplication, overlapping issues, midnight activation and expiry across New Year. It depends on those PDFs remaining accessible. The replay does not verify unattended server uptime.
- Open [the app](http://127.0.0.1:3000/) and check `/retete/omleta`, `/lista` and `/admin/sync`. A local production server was previously started on port 3000. Check whether it is still running before starting another. For production verification, stop the development server, run `npm run build`, then `npm start -- -H 127.0.0.1`.

## Code map

- `src/lib/catalog.ts`, `recipes.ts` and `pricing/index.ts` define ingredients, recipes and optimization across single stores and pairs. Prices use integer bani. Quantities use grams, milliliters or pieces. Kilogram offers are modeled as fixed packages.
- `src/lib/db.ts` owns SQLite tables, default URLs, feed selection, expiry and dashboard history. Persisted source settings survive changes to defaults. Inspect the registry when a local run differs from a fresh checkout. The `storefront` table holds the most recent validated selection per channel, atomically replaced on changes. Daily observations expire at Bucharest midnight. Dated deals follow their own validity windows.
- Under `src/lib/sync/`, `discovery.ts` handles Lidl and generic sources, `retailers.ts` handles retailer hubs and structured prices, and `auchan.ts` handles Digital Catalogue. `http.ts` checks HTTPS hosts and redirects. `manifest.ts` handles dates and catalog metadata.
- `storefront.ts` handles online deduplication, product variants, search terms and bounded concurrency. Readers live in `freshful.ts`, `sezamo.ts`, `delivery.ts` and `auchan-online.ts`. Check with `tests/storefront.test.ts` and measure both coverage modes using `scripts/coverage.ts`.
- `pdf-text.ts` reads PDF labels and coordinates. `prices.ts` validates units, reductions, dates and provenance. `vision.ts` contains normalization and optional paid extraction.
- `src/lib/sync/index.ts` coordinates per-store leases, discovery, extraction, transactional writes and run status. For weekly catalogs a correction at an unchanged URL with identical metadata may evade deduplication. Check this before assuming a parser change will reprocess an existing catalog.
- `tests/retailers.test.ts` covers parser fixtures. `tests/weekly.test.ts` covers retries and rollover. Other tests cover synchronization, pricing and cron authorization.

## Scheduling and deployment

`src/instrumentation.ts` starts `src/lib/sync/scheduler.ts`. At 07:00 Europe/Bucharest the server checks Lidl on Monday, Kaufland/Penny/Carrefour/Froo on Wednesday and Mega Image/Profi/Auchan on Thursday. Freshful, Sezamo, Bringo, Wolt and Auchan online run daily at 07:00. Between midnight and a successful refresh, daily observations are absent. Without Vision keys, official sources lacking coverage or with an error or partial import also retry daily at 07:00. Expired offers archive at midnight.

Keep the Node server running with writable persistent SQLite storage. External scheduling uses `LOCAL_CRON=0`, `CRON_SECRET` and an authenticated GET to `/api/cron/sync-catalogs?scheduled=1` with a Bearer token. Omitting the query runs all stores. The cron secret protects only that route. Keep admin access private until the UI and server actions are protected. A GitHub push alone does not run the scheduler.

## Next development priorities

1. **Verify unattended operation.** Check actual cron logs across weekly releases with persistent storage. Watch for downtime, silent format changes and missing prior issues at year boundaries. The Mega Image previous-issue lookup currently stays within the publication year.
2. **Increase discount coverage.** Improve PDF label association, promotion discovery, and detection of incomplete sources. Measure dated offers separately from daily markdowns and plain observations. Keep exact ingredient checks in recipe matching.
3. **Check the next Profi edition.** Verify that the Flipsnack embed still serves the current issue. Keep platform observations separate from in-store offers. Verify the next Froo fixed-price match against its actual printed terms.
4. **Validate and publish.** Run the isolated live checks and persistent sync, including a repeat. Review per-store failures and verify the ingredient and recipe totals in both modes. Keep credentials, SQLite files, downloaded material and build artifacts out of Git.
