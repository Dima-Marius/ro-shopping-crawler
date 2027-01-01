import { desc, eq, sql } from "drizzle-orm";
import { active, ingredients, onlineStores, stores, today, zone, type Store, type Offer } from "../catalog";
import { db, archive, catalogs, feed, offers, row, runs, sources, snapshots } from "../db";
import { seedOffers } from "../seed";
import { fetcher, sha, type Catalog, type CatalogFetcher } from "./discovery";
import { load } from "./http";
import { readPrices } from "./pdf-text";
import { auchanPrices } from "./auchan";
import { checked, observedPrice, type Verified } from "./prices";
import { extract, normalizeItem, type Meter } from "./vision";

function hourInBucharest(date: Date) {
  return Number(
    date.toLocaleTimeString("ro-RO", {
      timeZone: zone,
      hour: "2-digit",
      hourCycle: "h23",
    }),
  );
}
export function scheduled(date: Date) {
  const day = new Date(today(date)).getUTCDay();
  const hour = hourInBucharest(date);
  const groups: Record<number, Store[]> = {
    1: ["Lidl"],
    3: ["Kaufland", "Penny", "Carrefour", "Froo"],
    4: ["Mega Image", "Profi", "Auchan"],
  };
  return {
    cleanup: hour === 0,
    shops: hour === 7 ? [...(groups[day] ?? []), ...onlineStores] : [],
  };
}
export function discoveryTimeout(store: Store) {
  if (store === "Auchan online" || store === "Sezamo") return 195000;
  return (onlineStores as readonly Store[]).includes(store) ? 120000 : 60000;
}

function refreshStorefront(c: Catalog, day: string) {
  if (c.validFrom !== day || today() !== day) throw Error("Data importului s-a schimbat");
  const data: Offer[] = [];
  for (const p of c.prices ?? []) {
    if (!p.from || !p.to) continue;
    const offer = checked({ ...c, validFrom: p.from, validTo: p.to }, p)?.data;
    if (offer && active(offer, day)) {
      // An unrelated SKU changing in the same storefront should not change
      // this product's identity in a saved shopping list.
      offer.id = sha(JSON.stringify([c.store, p.url, offer.from, offer.to, offer.size, offer.price]));
      data.push(offer);
    }
  }
  for (const p of c.observations ?? []) {
    const offer = observedPrice(c, p, day);
    if (offer) data.push(offer);
  }
  if (!data.length) throw Error("Niciun preț online confirmat");
  if (c.warning) {
    // Retain already verified, still active products after an interrupted sweep.
    const previous = db().select().from(snapshots).where(eq(snapshots.store, c.store)).get();
    const seen = new Set(data.map((o) => o.source?.url));
    for (const o of previous?.data ?? []) if (active(o, day) && !seen.has(o.source?.url)) data.push(o);
  }
  const record = { store: c.store, hash: sha(JSON.stringify(data)), data };
  const changed = db()
    .insert(snapshots)
    .values(record)
    .onConflictDoUpdate({
      target: snapshots.store,
      set: record,
      setWhere: sql`${snapshots.hash} <> ${record.hash}`,
    })
    .run().changes;
  const observed = data.filter((o) => o.observed).length;
  return { changed, observed, deals: data.length - observed };
}
export function catalogKey(c: Catalog, simulate: boolean) {
  return [c.store, simulate ? "demo" : "weekly-catalog-v3", c.contentHash].join(":");
}
function simulateItems(store: Store, c?: Catalog) {
  return seedOffers(today())
    .filter((o) => o.store === store)
    .map((o) =>
      normalizeItem(
        {
          raw_name: o.name,
          brand: o.brand,
          canonical_ingredient_id: o.ingredient,
          promo_price_ron: o.price / 100,
          regular_price_ron: o.regular / 100,
          pack_quantity: o.size,
          pack_unit: ingredients[o.ingredient].unit,
          discount_pct: Math.round(100 * (1 - o.price / o.regular)),
          confidence_score: 0.93,
        },
        c ?? {
          store,
          validFrom: o.from,
          validTo: o.to,
          contentHash: "offline",
        },
      ),
    );
}
async function readCatalog(c: Catalog, simulation: boolean, meter: Meter, signal: AbortSignal) {
  if (c.format === "structured") {
    const output: Verified[] = [];
    let prices = c.prices ?? [];
    if (c.store === "Penny" && c.pennyProducts?.length && c.pdfUrl) {
      try {
        prices = await (await import("./penny-image")).pennyImages(c, signal);
      } catch (e) {
        c.warning = "Penny · citire pliant incompletă · " + String(e).slice(0, 120);
      }
    }
    if (c.store === "Carrefour" && c.printedPages?.length) {
      try {
        prices = await (await import("./carrefour-image")).recover(c, signal);
      } catch (e) {
        c.warning = "Carrefour · citire imagini incompletă · " + String(e).slice(0, 120);
      }
    }
    for (const p of prices) {
      const offer = checked(c, p);
      if (offer) output.push(offer);
    }
    return { output, rejected: prices.length - output.length };
  }
  if (c.format === "auchan") return auchanPrices(c, signal);
  if (c.format) return readPrices(c, signal);
  if (simulation) return { output: simulateItems(c.store, c), rejected: 0 };
  return extract(c, meter, signal);
}
export async function syncStore(store: Store, plugin?: CatalogFetcher) {
  const now = Date.now(),
    until = now + 330000;
  if (
    !db().run(
      sql`INSERT INTO lease (name,until) VALUES (${store},${until}) ON CONFLICT(name) DO UPDATE SET until=excluded.until WHERE lease.until<${now}`,
    ).changes
  )
    return "În curs";
  const keyless = !process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY;
  let simulation = keyless;
  const meter: Meter = { usd: 0, calls: 0 };
  const day = today();
  let observed = 0,
    published = 0,
    upcoming = 0;
  let items = 0,
    processed = 0,
    errors = 0;
  const log: string[] = [];
  const describe = (e: unknown) => (e instanceof Error ? e.message.slice(0, 200) : "Eroare necunoscută");
  try {
    const { url } = db().select().from(sources).where(eq(sources.store, store)).get()!;
    const signal = AbortSignal.timeout(discoveryTimeout(store));
    const reader = plugin ?? fetcher(store, url);
    simulation = keyless && !reader.liveOnly;
    const discovered = await reader.discover(url, signal);
    const current = discovered.filter((c) => !c.validTo || c.validTo >= today());
    if (!current.length) throw Error("Niciun catalog curent detectat. Verifică sursa sau manifestul.");
    simulation = simulation && !current.some((c) => c.format);
    const processing = AbortSignal.timeout(285000 - discoveryTimeout(store));
    for (const c of current) {
      try {
        if (c.format === "online") {
          if (c.store !== store || simulation) throw Error("Magazin neconfirmat");
          if (c.warning) {
            errors++;
            log.push(c.warning);
          }
          const batch = refreshStorefront(c, day);
          log.push(
            c.title + " · " + batch.deals + " oferte datate · " + batch.observed + " prețuri observate azi",
          );
          if (batch.changed) {
            processed++;
            published += batch.deals;
            observed += batch.observed;
            items += batch.deals + batch.observed;
          }
          continue;
        }
        if (keyless && !simulation && !c.format) throw Error("Nu există cititor local pentru acest catalog");
        // A hub may overwrite the same flipbook URLs each week.
        if (!simulation && c.pageImageUrls.length && (!c.validFrom || !c.validTo)) {
          const cover = await load(
            store,
            c.pageImageUrls[0],
            AbortSignal.any([processing, AbortSignal.timeout(15000)]),
          );
          c.contentHash = sha(c.contentHash + sha(cover.bytes));
        }
        if (!simulation && !c.format && !c.pageImageUrls.length && c.pdfUrl && !c.pdf) {
          c.pdf = (
            await load(store, c.pdfUrl, AbortSignal.any([processing, AbortSignal.timeout(15000)]), 40_000_000)
          ).bytes;
          c.contentHash = sha(c.pdf);
        }
        const key = catalogKey(c, simulation);
        if (db().select().from(catalogs).where(eq(catalogs.key, key)).get()) {
          log.push("Deja procesat · " + c.title);
          continue;
        }
        let result = await readCatalog(c, simulation, meter, processing);
        if (c.warning) {
          errors++;
          log.push(c.warning);
        }
        if (!result.output.length && c.validFrom > day) {
          log.push(c.title + " · catalog viitor, fără reduceri confirmate");
          continue;
        }
        if (c.format && !result.output.length && !keyless && (c.pageImageUrls.length || c.pdf))
          result = await extract(c, meter, processing);
        if (!result.output.length) throw Error("Nicio reducere confirmată în catalog");
        if (c.validTo && c.validTo < today()) {
          log.push("Expirat · " + c.title);
          continue;
        }
        let added = 0,
          live = 0,
          future = 0;
        db().transaction((tx) => {
          // Replace earlier parses of the same printed edition atomically.
          // Product names can change when a formerly missing line is recovered.
          // Never merge products just because their sizes and prices coincide.
          if (
            !simulation &&
            !c.warning &&
            (c.format === "lidl" || (store === "Carrefour" && c.format === "structured"))
          ) {
            const ids = new Set(result.output.map((o) => o.data.id));
            const pages = new Set(c.pageImageUrls);
            const previous = tx.select().from(offers).where(eq(offers.status, "published")).all();
            for (const { data: o } of previous) {
              if (o.demo || o.store !== store || !o.source || ids.has(o.id)) continue;
              if (
                o.source.catalogHash === c.contentHash ||
                (store === "Carrefour" && pages.has(o.source.url))
              )
                tx.update(offers).set({ status: "archived" }).where(eq(offers.id, o.id)).run();
            }
          }
          if (!c.warning)
            tx.insert(catalogs)
              .values({
                key,
                store,
                title: c.title,
                url: c.sourceUrl,
                start: c.validFrom,
                end: c.validTo,
                simulated: simulation,
              })
              .run();
          if (!simulation)
            for (const { data, confidence } of result.output) {
              if (data.demo || data.store !== store || !data.source?.url || !(data.source.page > 0))
                throw Error("Ofertă fără sursă reală");
              const record = row(data, confidence);
              const changes = tx.insert(offers).values(record).onConflictDoNothing().run().changes;
              added += changes;
              if (record.status === "published") {
                if (active(data, day)) live += changes;
                if (data.from > day) future += changes;
              }
            }
        });
        items += simulation ? result.output.length : added;
        published += live;
        upcoming += future;
        processed++;
        log.push(
          c.title +
            " · " +
            (c.validFrom || "?") +
            " – " +
            (c.validTo || "?") +
            (result.rejected ? " · " + result.rejected + " invalide" : ""),
        );
      } catch (e) {
        errors++;
        log.push(c.title + " · " + describe(e));
        if (processing.aborted || meter.calls >= 60 || meter.usd >= 1) break;
      }
    }
  } catch (e) {
    errors++;
    log.push(describe(e));
  } finally {
    db().run(sql`DELETE FROM lease WHERE name=${store} AND until=${until}`);
  }
  const status = errors
    ? processed
      ? "Parțial"
      : "Eroare"
    : processed
      ? simulation
        ? "Simulare"
        : published
          ? "OK"
          : observed
            ? "Prețuri online"
            : upcoming
              ? "Programat"
              : "Verificare"
      : "Neschimbat";
  if (simulation && errors && !processed) {
    items = simulateItems(store).length;
    log.push("Test local pe date demo, fără catalog verificat.");
  }
  if (simulation)
    log.unshift(
      "Fără cheie Vision. " + (items ? items + " produse simulate, nimic publicat." : "Nimic publicat."),
    );
  else if (processed && !observed) log.unshift(published + " active azi, " + upcoming + " viitoare");
  db()
    .insert(runs)
    .values({
      store,
      time: Date.now(),
      status,
      items,
      cost: meter.usd,
      message: log.join(" · ").slice(0, 3500),
    })
    .run();
  return status;
}
export async function syncAll(shops: readonly Store[] = stores) {
  archive();
  const results = await Promise.allSettled(shops.map((s) => syncStore(s)));
  return results.map((r, i) => ({
    store: shops[i],
    status: r.status === "fulfilled" ? r.value : "Eroare internă",
  }));
}
export async function tick(date = new Date()) {
  const { cleanup, shops } = scheduled(date);
  // A missed release must not leave the chain empty for an entire week.
  // Only retry the free official readers outside their scheduled weekday.
  if (hourInBucharest(date) === 7 && !process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) {
    const covered = new Set(feed({ allowDemo: false }).data.map((o) => o.store));
    for (const { store, url } of db().select().from(sources).all()) {
      if (shops.includes(store) || !fetcher(store, url).liveOnly) continue;
      const last = db().select().from(runs).where(eq(runs.store, store)).orderBy(desc(runs.id)).get();
      if (!covered.has(store) || last?.status === "Parțial" || last?.status === "Eroare") shops.push(store);
    }
  }
  return {
    archived: cleanup ? archive() : 0,
    results: shops.length ? await syncAll(shops) : [],
  };
}
