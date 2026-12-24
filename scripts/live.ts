import Database from "better-sqlite3";
import { existsSync } from "node:fs";
import { eq } from "drizzle-orm";
import { active, money, stores, today, type Store } from "../src/lib/catalog";
import { db, feed, sources, runs } from "../src/lib/db";
import { priceUnit, quantity, unitPrice } from "../src/lib/pricing";
import { fetcher } from "../src/lib/sync/discovery";
import { inspectPage } from "../src/lib/sync/vision";
import { syncStore } from "../src/lib/sync";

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
  const discovered = await fetcher(store, url).discover(url, AbortSignal.timeout(15000));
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
  if (!provider) {
    const c = candidates[0];
    const preview = await inspectPage(c, AbortSignal.timeout(15000));
    console.log(store, c.title, c.validFrom || "?", c.validTo || "?", c.sourceUrl, preview);
    throw Error("Catalog accesibil. Extracția necesită o cheie Vision.");
  }
  const status = await syncStore(store, { discover: async () => candidates });
  const run = db().select().from(runs).where(eq(runs.store, store)).get();
  const prices = feed({ allowDemo: false }).data.filter(
    (o) =>
      o.store === store &&
      o.demo === false &&
      active(o, day) &&
      o.source?.url &&
      Number.isFinite(unitPrice(o)) &&
      o.price > 0 &&
      o.price < o.regular,
  );
  if (!prices.length || status !== "OK")
    throw Error(status + " · " + prices.length + " oferte active cu sursă · " + (run?.message ?? ""));
  console.log(store, prices.length, "oferte active. Verifică prețurile în catalog:");
  console.table(
    prices
      .slice(0, 3)
      .map((o) => ({
        produs: o.name,
        pachet: quantity(o.ingredient, o.size),
        lei: money(o.price),
        unitate: money(unitPrice(o)) + " lei/" + priceUnit(o.ingredient),
        deLa: o.from,
        panaLa: o.to,
        pagina: o.source!.page,
        sursa: o.source!.url,
      })),
  );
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
  if (failures) process.exitCode = 1;
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
