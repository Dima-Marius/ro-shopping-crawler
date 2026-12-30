import Database from "better-sqlite3";
import { existsSync } from "node:fs";
import { eq } from "drizzle-orm";
import { active, money, stores, today, type Store } from "../src/lib/catalog";
import { db, feed, sources, runs, offers } from "../src/lib/db";
import { priceUnit, quantity, unitPrice } from "../src/lib/pricing";
import { fetcher } from "../src/lib/sync/discovery";
import { inspectPage } from "../src/lib/sync/vision";
import { discoveryTimeout, syncStore } from "../src/lib/sync";
import { printCoverage } from "./coverage";

// Only copy the source registry. Cached offers, jobs, demo data and processed
// hashes must never satisfy this test or affect a later real import.
function isolate() {
  const file = process.env.DB_FILE || "cosul.sqlite";
  process.env.DB_FILE = ":memory:";
  if (!existsSync(file)) return;
  const prev = new Database(file, { readonly: true, fileMustExist: true });
  try {
    if (!prev.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='source'").get()) return;
    for (const entry of prev.prepare("SELECT store,url FROM source").all() as {
      store: Store;
      url: string;
    }[]) {
      db().update(sources).set({ url: entry.url }).where(eq(sources.store, entry.store)).run();
    }
  } finally {
    prev.close();
  }
}
const provider = process.env.GEMINI_API_KEY ? "Gemini" : process.env.OPENAI_API_KEY ? "OpenAI" : null;
async function check(store: Store) {
  const { url } = db().select().from(sources).where(eq(sources.store, store)).get()!;
  const discovered = await fetcher(store, url).discover(url, AbortSignal.timeout(discoveryTimeout(store)));
  const day = today();
  const candidates = discovered
    .filter(
      (c) =>
        (!c.validFrom || c.validFrom <= day) &&
        (!c.validTo || c.validTo >= day) &&
        !/non.food|scule|unelte|jucării|textile/i.test(c.title),
    )
    .sort((a, b) => Number(!!b.validFrom && !!b.validTo) - Number(!!a.validFrom && !!a.validTo));
  if (!candidates.length)
    throw Error(discovered.length ? "Niciun catalog alimentar curent" : "Niciun catalog detectat");
  for (const c of candidates) {
    const pages = c.pageImageUrls.length;
    console.log(store, "· catalog detectat ·", c.title, pages ? pages + " pagini" : "", c.pdfUrl ?? c.sourceUrl);
  }
  if (!provider && !candidates.some((c) => c.format)) {
    const c = candidates[0];
    const preview = await inspectPage(c, AbortSignal.timeout(15000));
    console.log(store, c.title, c.validFrom || "?", c.validTo || "?", c.sourceUrl, preview);
    throw Error("Catalog accesibil. Extracția necesită o cheie Vision.");
  }
  const status = await syncStore(store, { liveOnly: true, discover: async () => candidates });
  const run = db().select().from(runs).where(eq(runs.store, store)).get();
  const prices = feed({ allowDemo: false }).data.filter(
    (o) =>
      o.store === store &&
      o.demo === false &&
      !o.observed &&
      active(o, day) &&
      o.source?.url &&
      Number.isInteger(o.source.page) &&
      o.source.page > 0 &&
      o.source.catalogHash &&
      Number.isFinite(unitPrice(o)) &&
      o.price > 0 &&
      o.price < o.regular,
  );
  const future = db()
    .select()
    .from(offers)
    .where(eq(offers.status, "published"))
    .all()
    .map((r) => r.data)
    .filter((o) => o.store === store && o.demo === false && o.from > day && o.source?.url);
  for (const o of future.slice(0, 3))
    console.log(
      store,
      "· viitoare, exclusă din total ·",
      o.name,
      quantity(o.ingredient, o.size),
      money(o.price),
      o.from,
      o.to,
      o.source!.url,
    );
  const observed = feed({ allowDemo: false, includeObserved: true }).data.filter(
    (o) => o.store === store && o.observed,
  );
  if (observed.length)
    console.log(
      store,
      "·",
      observed.length,
      "prețuri observate azi, excluse din reduceri · exemplu",
      observed[0].name,
      money(observed[0].price),
      observed[0].source?.url,
    );
  if (!prices.length || status !== "OK")
    throw Error(status + " · " + prices.length + " oferte active cu sursă · " + (run?.message ?? ""));
  console.log(store, prices.length, "oferte active. Verifică prețurile în catalog:");
  console.table(
    prices.map((o) => ({
      marca: o.brand,
      produs: o.name,
      pachet: quantity(o.ingredient, o.size),
      lei: money(o.price),
      anterior: money(o.regular),
      unitate: money(unitPrice(o)) + " lei/" + priceUnit(o.ingredient),
      deLa: o.from,
      panaLa: o.to,
      pagina: o.source!.page,
    })),
  );
  for (const url of new Set(prices.map((o) => o.source!.url))) console.log(store, "·", url);
  return prices.length;
}
async function main() {
  const args = process.argv.slice(2);
  const selected = stores.filter((store) => !args.length || args.includes(store));
  if (args.some((s) => !stores.includes(s as Store)))
    throw Error("Magazin necunoscut. Opțiuni: " + stores.join(", "));
  isolate();
  console.log(
    "Test live ·",
    today(),
    "·",
    provider ?? "fără cheie Vision",
    "· SQLite în memorie, fără simulare",
  );
  const results = await Promise.allSettled(selected.map(check));
  const failures = results.filter((r) => r.status === "rejected").length;
  results.forEach((r, i) => {
    if (r.status === "rejected")
      console.error(selected[i], r.reason instanceof Error ? r.reason.message : "Eroare");
  });
  console.log(selected.length - failures + "/" + selected.length + " magazine cu import live reușit.");
  console.log(
    results.reduce((sum, r) => sum + (r.status === "fulfilled" ? r.value : 0), 0),
    "oferte active verificate automat.",
  );
  const { data, day } = feed({ allowDemo: false, includeObserved: true });
  printCoverage(
    data.filter((o) => o.observed || results[selected.indexOf(o.store)]?.status === "fulfilled"),
    day,
  );
  if (failures) process.exitCode = 1;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
