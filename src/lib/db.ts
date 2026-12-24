import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { and, desc, eq, gte, lte, lt, inArray } from "drizzle-orm";
import { stores, today, zone, type Store, type Offer } from "./catalog";
import { seedOffers } from "./seed";

const defaults: Record<Store, string> = {
  Lidl: "https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO",
  Kaufland: "https://www.kaufland.ro/cataloage-cu-reduceri.html",
  Penny: "https://www.penny.ro/oferte",
  Profi: "https://www.profi.ro/reviste-ro/",
  "Mega Image": "https://revista.mega-image.ro/",
  Carrefour: "https://carrefour.ro/cataloage",
  Auchan: "https://www.auchan.ro/cataloage",
};
export const sources = sqliteTable("source", {
  store: text().$type<Store>().primaryKey(),
  url: text().notNull(),
});
export const catalogs = sqliteTable("catalog", {
  key: text().primaryKey(),
  store: text().$type<Store>().notNull(),
  title: text().notNull(),
  url: text().notNull(),
  start: text().notNull(),
  end: text().notNull(),
  simulated: integer({ mode: "boolean" }).notNull(),
});
export const offers = sqliteTable("offer", {
  id: text().primaryKey(),
  data: text({ mode: "json" }).$type<Offer>().notNull(),
  start: text().notNull(),
  end: text().notNull(),
  status: text().$type<"published" | "review" | "archived" | "rejected">().notNull(),
  confidence: real().notNull(),
});
export const runs = sqliteTable("sync_run", {
  id: integer().primaryKey(),
  store: text().$type<Store>().notNull(),
  time: integer().notNull(),
  status: text().notNull(),
  items: integer().notNull(),
  cost: real().notNull(),
  message: text().notNull(),
});
function open() {
  const sqlite = new Database(process.env.DB_FILE || "cosul.sqlite");
  sqlite.pragma("journal_mode = WAL");
  sqlite.exec(`
 CREATE TABLE IF NOT EXISTS source(store TEXT PRIMARY KEY,url TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS catalog(key TEXT PRIMARY KEY, store TEXT,title TEXT,url TEXT,start TEXT,end TEXT,simulated INTEGER);
 CREATE TABLE IF NOT EXISTS offer(id TEXT PRIMARY KEY,data TEXT,start TEXT,end TEXT,status TEXT,confidence REAL);
 CREATE INDEX IF NOT EXISTS availability ON offer(status,end,start);
 CREATE TABLE IF NOT EXISTS sync_run(id INTEGER PRIMARY KEY,store TEXT,time INTEGER,status TEXT,items INTEGER,cost REAL,message TEXT);
 CREATE TABLE IF NOT EXISTS lease(name TEXT PRIMARY KEY,until INTEGER);
 `);
  const db = drizzle(sqlite);
  db.insert(sources)
    .values(stores.map((store) => ({ store, url: defaults[store] })))
    .onConflictDoNothing()
    .run();
  return db;
}
const shared = globalThis as typeof globalThis & { grocery?: ReturnType<typeof open>; seedDay?: string };
export function db() {
  return (shared.grocery ??= open());
}
export function archive(day = today()) {
  return db()
    .update(offers)
    .set({ status: "archived" })
    .where(and(lt(offers.end, day), inArray(offers.status, ["published", "review"])))
    .run().changes;
}
export function row(data: Offer, confidence: number) {
  return {
    id: data.id,
    start: data.from,
    end: data.to,
    data,
    confidence,
    status: confidence >= 0.85 ? ("published" as const) : ("review" as const),
  };
}
export function seed(day = today()) {
  const data = seedOffers(day);
  db().transaction((tx) => {
    for (const item of data)
      tx.insert(offers)
        .values(row(item, 1))
        .onConflictDoUpdate({ target: offers.id, set: { data: item } })
        .run();
  });
  return data.length;
}
export function feed({ allowDemo = true } = {}) {
  const day = today();
  const read = () =>
    db()
      .select({ data: offers.data })
      .from(offers)
      .where(and(eq(offers.status, "published"), gte(offers.end, day), lte(offers.start, day)))
      .all()
      .map((r) => r.data);
  let data = read();
  const live = data.filter((o) => !o.demo);
  if (live.length || !allowDemo) return { data: live, day, demo: false };
  if (shared.seedDay !== day) {
    seed(day);
    shared.seedDay = day;
    data = read();
  }
  return { data, day, demo: true };
}
export function dashboard() {
  const day = today();
  const info = db()
    .select()
    .from(sources)
    .all()
    .map((source) => {
      const history = db()
        .select()
        .from(runs)
        .where(eq(runs.store, source.store))
        .orderBy(desc(runs.id))
        .limit(6)
        .all();
      const success = db()
        .select()
        .from(runs)
        .where(and(eq(runs.store, source.store), inArray(runs.status, ["OK", "Simulare", "Neschimbat"])))
        .orderBy(desc(runs.id))
        .get();
      const windows = db()
        .select()
        .from(catalogs)
        .where(and(eq(catalogs.store, source.store), gte(catalogs.end, day)))
        .orderBy(catalogs.start)
        .all();
      return { ...source, history, success, windows };
    });
  const review = db()
    .select()
    .from(offers)
    .where(and(eq(offers.status, "review"), gte(offers.end, day)))
    .all();
  return {
    info,
    review,
    vision: process.env.GEMINI_API_KEY ? "Gemini" : process.env.OPENAI_API_KEY ? "OpenAI" : "Simulare",
    local: process.env.LOCAL_CRON !== "0" && !process.env.VERCEL,
    zone,
  };
}
