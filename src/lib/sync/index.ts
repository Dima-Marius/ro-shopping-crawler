import { eq, sql } from "drizzle-orm";
import { ingredients, stores, today, zone, type Store } from "../catalog";
import { db, archive, catalogs, offers, row, runs, sources } from "../db";
import { seedOffers } from "../seed";
import { fetcher, sha, type Catalog, type CatalogFetcher } from "./discovery";
import { load } from "./http";
import { extract, normalizeItem, type Meter } from "./vision";

export function scheduled(date: Date) {
  const day = new Date(today(date)).getUTCDay();
  const hour = Number(
    date.toLocaleTimeString("ro-RO", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }),
  );
  const groups: Record<number, Store[]> = {
    1: ["Lidl"],
    3: ["Kaufland", "Penny", "Carrefour"],
    4: ["Mega Image", "Profi", "Auchan"],
  };
  return { cleanup: hour === 0, shops: hour === 7 ? (groups[day] ?? []) : [] };
}
export function catalogKey(c: Catalog, simulate: boolean) {
  return [c.store, simulate ? "demo" : "live", c.contentHash].join(":");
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
        c ?? { store, validFrom: o.from, validTo: o.to, contentHash: "offline" },
      ),
    );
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
  const simulation = !process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY;
  const meter: Meter = { usd: 0, calls: 0 };
  let items = 0,
    processed = 0,
    errors = 0;
  const log: string[] = [];
  const describe = (e: unknown) => (e instanceof Error ? e.message.slice(0, 200) : "Eroare necunoscută");
  try {
    const { url } = db().select().from(sources).where(eq(sources.store, store)).get()!;
    const signal = AbortSignal.timeout(15000);
    const discovered = await (plugin ?? fetcher(store, url)).discover(url, signal);
    const current = discovered.filter(
      (c) => (!c.validTo || c.validTo >= today()) && !/non.food|scule|unelte|jucării|textile/i.test(c.title),
    );
    if (!current.length) throw Error("Niciun catalog alimentar detectat. Verifică sursa sau manifestul.");
    const processing = AbortSignal.timeout(270000);
    for (const c of current) {
      try {
        // A hub may overwrite the same flipbook URLs each week.
        if (!simulation && c.pageImageUrls.length && (!c.validFrom || !c.validTo)) {
          const cover = await load(
            store,
            c.pageImageUrls[0],
            AbortSignal.any([processing, AbortSignal.timeout(15000)]),
          );
          c.contentHash = sha(c.contentHash + sha(cover.bytes));
        }
        if (!simulation && !c.pageImageUrls.length && c.pdfUrl && !c.pdf) {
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
        const result = simulation
          ? { output: simulateItems(store, c), rejected: 0 }
          : await extract(c, meter, processing);
        if (c.validTo && c.validTo < today()) {
          log.push("Expirat · " + c.title);
          continue;
        }
        let added = 0;
        db().transaction((tx) => {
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
              added += tx.insert(offers).values(row(data, confidence)).onConflictDoNothing().run().changes;
            }
        });
        items += simulation ? result.output.length : added;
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
        : "OK"
      : "Neschimbat";
  if (simulation && errors && !processed) {
    items = simulateItems(store).length;
    log.push("Test local pe date demo, fără catalog verificat.");
  }
  if (simulation)
    log.unshift(
      "Fără cheie Vision. " + (items ? items + " produse simulate, nimic publicat." : "Nimic publicat."),
    );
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
  return { archived: cleanup ? archive() : 0, results: shops.length ? await syncAll(shops) : [] };
}
