import { afterEach, expect, it, vi } from "vitest";
import { stores, onlineStores } from "../src/lib/catalog";
import { feed, seed } from "../src/lib/db";
import { tick } from "../src/lib/sync";
import * as discovery from "../src/lib/sync/discovery";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("retries a missed release at 07:00, activates the next period and archives the old one", async () => {
  vi.stubEnv("DB_FILE", ":memory:");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T05:00:00Z")); // Monday, 07:00 in Bucharest.
  seed();
  let attempts = 0;
  const catalog = (validFrom: string, validTo: string, price: number): discovery.Catalog => ({
    store: "Lidl",
    format: "structured",
    sourceUrl: "https://www.lidl.ro/",
    title: "Catalog",
    validFrom,
    validTo,
    catalogId: validFrom,
    contentHash: discovery.sha(validFrom),
    pageImageUrls: ["https://www.lidl.ro/" + validFrom + ".jpg"],
    labels: [],
    prices: [{ name: "Banane", size: "per kg", page: 1, price, regular: 10, percent: 100 - 10 * price }],
  });
  vi.spyOn(discovery, "fetcher").mockImplementation((store) => ({
    liveOnly: true,
    async discover() {
      if (store !== "Lidl") return [];
      if (++attempts === 1) throw Error("HTTP 503");
      return [catalog("2026-12-28", "2027-01-03", 5), catalog("2027-01-04", "2027-01-10", 6)];
    },
  }));

  const first = await tick();
  expect(first.results).toHaveLength(stores.length);
  expect(first.results).toContainEqual({ store: "Lidl", status: "Eroare" });
  expect(feed({ allowDemo: false }).data).toEqual([]);

  vi.setSystemTime(new Date("2026-12-29T04:00:00Z"));
  expect((await tick()).results).toEqual([]);
  vi.setSystemTime(new Date("2026-12-29T05:00:00Z"));
  expect((await tick()).results).toContainEqual({ store: "Lidl", status: "OK" });
  expect(feed().data).toMatchObject([{ store: "Lidl", price: 500, demo: false }]);

  vi.setSystemTime(new Date("2026-12-30T05:00:00Z"));
  expect((await tick()).results.map((r) => r.store)).not.toContain("Lidl");
  vi.setSystemTime(new Date("2027-01-03T22:00:00Z")); // Local midnight on January 4.
  expect((await tick()).archived).toBeGreaterThan(0);
  expect(feed().data).toMatchObject([{ store: "Lidl", price: 600, demo: false }]);
  vi.setSystemTime(new Date("2027-01-04T05:00:00Z"));
  expect((await tick()).results).toContainEqual({ store: "Lidl", status: "Neschimbat" });
  expect(attempts).toBe(3);

  vi.stubEnv("GEMINI_API_KEY", "test-only");
  vi.setSystemTime(new Date("2027-01-05T05:00:00Z"));
  expect((await tick()).results.map((r) => r.store)).toEqual(onlineStores);
});
