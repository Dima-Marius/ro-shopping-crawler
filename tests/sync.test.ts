import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { PDFDocument } from "@napi-rs/canvas";
import { active, today, shift, onlineStores } from "../src/lib/catalog";
import { db, offers, feed, row, archive, dashboard } from "../src/lib/db";
import { seedOffers } from "../src/lib/seed";
import { scheduled, syncStore, catalogKey } from "../src/lib/sync";
import { allowed, type Load, postVision } from "../src/lib/sync/http";
import { LidlFetcher, RetailerHubAutoDiscovery, sha, type Catalog } from "../src/lib/sync/discovery";
import { candidatePages, extraction, inspectPage, normalizeItem } from "../src/lib/sync/vision";
vi.mock("../src/lib/sync/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/sync/http")>()),
  postVision: vi.fn(),
}));
beforeEach(() => {
  vi.stubEnv("DB_FILE", ":memory:");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
const day = today();
const overview = "https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO";
const page = "https://endpoints.leaflets.schwarz/zoom/1.jpg";
const sample: Catalog = {
  store: "Lidl",
  catalogId: "weekly",
  title: "Catalog",
  validFrom: day,
  validTo: shift(day, 6),
  contentHash: sha("sample"),
  sourceUrl: overview,
  pageImageUrls: [page],
  labels: [],
};
const item = {
  raw_name: "Iaurt grecesc",
  brand: "",
  canonical_ingredient_id: "iaurt_grecesc",
  promo_price_ron: 5.4,
  regular_price_ron: 8.2,
  discount_pct: 34,
  pack_quantity: 400,
  pack_unit: "g",
  confidence_score: 0.85,
};
it("reads nested Lidl metadata and skips expired slugs", async () => {
  const get: Load = async (_, url) => {
    const u = new URL(url);
    const detail = u.pathname.endsWith("/flyer");
    if (detail) {
      expect(u.searchParams.get("region_id")).toBe("0");
      expect(u.searchParams.get("flyer_identifier")).toBe("weekly");
    }
    const doc = detail
      ? {
          flyer: {
            offerStartDate: day,
            offerEndDate: shift(day, 6),
            pages: [{ zoom: page }],
            hiResPdfUrl: "/a.pdf",
          },
        }
      : {
          sections: [
            {
              flyers: [
                { status: "current", slug: "weekly" },
                { status: "expired", slug: "old" },
              ],
            },
          ],
        };
    return { url, type: "application/json", bytes: Buffer.from(JSON.stringify(doc)) };
  };
  const result = await new LidlFetcher(get).discover(overview, AbortSignal.timeout(1000));
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({
    catalogId: "weekly",
    pageImageUrls: [page],
    validFrom: day,
    pdfUrl: "https://endpoints.leaflets.schwarz/a.pdf",
  });
});
it("extracts direct and embedded URLs only on trusted hosts", async () => {
  const get: Load = async (_, url) => ({
    url,
    type: "text/html",
    bytes: Buffer.from(
      '<a href="/food.pdf">PDF</a><script>{"pages":["/1.jpg","/2.jpg"]}</script><iframe src="http://127.0.0.1"></iframe>',
    ),
  });
  const list = await new RetailerHubAutoDiscovery("Profi", get).discover(
    "https://www.profi.ro/reviste-ro/",
    AbortSignal.timeout(1000),
  );
  expect(list).toHaveLength(2);
  expect(allowed("Profi", "https://profi.ro.invalid/")).toBe(false);
  expect(allowed("Penny", "https://127.0.0.1/")).toBe(false);
  expect(allowed("Penny", "https://assets.kontent.ai/weekly.pdf")).toBe(true);
});
it("gates by confidence, pack dimensions and page metadata", () => {
  expect(candidatePages(6, ["", "", "Scule", "Jucării"])).toEqual([0, 1, 2, 3, 4, 5]);
  const good = normalizeItem(extraction.parse(item), sample);
  expect(row(good.data, good.confidence).status).toBe("published");
  expect(row(good.data, 0.84).status).toBe("review");
  expect(() => normalizeItem(extraction.parse({ ...item, pack_unit: "ml" }), sample)).toThrow();
  expect(() => extraction.parse({ ...item, price: "wrong" })).toThrow();
});
it("schedules both sides of daylight saving in Bucharest", () => {
  expect(scheduled(new Date("2026-01-05T05:00Z")).shops).toEqual(["Lidl", ...onlineStores]);
  expect(scheduled(new Date("2026-07-06T04:00Z")).shops).toEqual(["Lidl", ...onlineStores]);
  expect(scheduled(new Date("2026-07-06T05:00Z")).shops).toEqual([]);
  expect(scheduled(new Date("2026-07-07T21:00Z")).cleanup).toBe(true);
  expect(scheduled(new Date("2026-07-08T04:00Z")).shops).toEqual([
    "Kaufland",
    "Penny",
    "Carrefour",
    "Froo",
    ...onlineStores,
  ]);
});
it("archives only past offers, including unreviewed ones", () => {
  const [o] = seedOffers(day);
  expect(active(o, o.to)).toBe(true);
  expect(active(o, shift(o.from, -1))).toBe(false);
  for (const [id, offset] of [
    ["old", -1],
    ["now", 0],
  ] as const)
    db()
      .insert(offers)
      .values(row({ ...o, id, to: shift(day, offset) }, 0.5))
      .run();
  expect(archive(day)).toBe(1);
  expect(dashboard().review.map((x) => x.id)).toEqual(["now"]);
});
it("deduplicates in SQLite without publishing demos or blocking later real runs", async () => {
  expect(sha("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  expect(catalogKey(sample, true)).not.toBe(catalogKey(sample, false));
  const plugin = { discover: async () => [sample] };
  expect(await syncStore("Lidl", plugin)).toBe("Simulare");
  expect(await syncStore("Lidl", plugin)).toBe("Neschimbat");
  expect(feed().data).toHaveLength(175);
  expect(feed().demo).toBe(true);
  expect(feed({ allowDemo: false }).data).toEqual([]);
});
it("renders a PDF, retries after provider failure, prefilters pages, reviews and publishes atomically", async () => {
  vi.stubEnv("OPENAI_API_KEY", "fixture");
  const pdf = new PDFDocument();
  for (let n = 0; n < 3; n++) {
    const ctx = pdf.beginPage(200, 300);
    ctx.fillRect(10, 10, 40, 40);
    pdf.endPage();
  }
  const bytes = pdf.close();
  const plugin = {
    discover: async () => [{ ...sample, pageImageUrls: [], pdf: bytes, contentHash: sha(bytes) }],
  };
  const post = vi.mocked(postVision);
  const reply = (value: unknown) => ({
    choices: [{ message: { content: JSON.stringify(value) } }],
    usage: { prompt_tokens: 100, completion_tokens: 50 },
  });
  post
    .mockRejectedValueOnce(Error("unavailable"))
    .mockResolvedValueOnce(reply({ food: [false, true, false] }))
    .mockResolvedValueOnce(
      reply({
        items: [
          { ...item, image_position: 1 },
          { ...item, image_position: 1, brand: "Other", confidence_score: 0.7 },
        ],
      }),
    );
  expect(await syncStore("Lidl", plugin)).toBe("Eroare");
  expect(await syncStore("Lidl", plugin)).toBe("OK");
  expect(await syncStore("Lidl", plugin)).toBe("Neschimbat");
  expect(post).toHaveBeenCalledTimes(3);
  expect(feed().data).toHaveLength(1);
  expect(feed().data[0].source).toEqual({
    url: sample.sourceUrl + "#page=2",
    page: 2,
    catalogHash: sha(bytes),
  });
  expect(feed().demo).toBe(false);
  expect(dashboard().review.some((r) => r.data.brand === "Other")).toBe(true);
});
it("reports connection failures even when running an offline demo", async () => {
  expect(
    await syncStore("Profi", {
      discover: async () => {
        throw Error("offline");
      },
    }),
  ).toBe("Eroare");
  const store = dashboard().info.find((s) => s.store === "Profi")!;
  expect(store.history[0].items).toBe(25);
  expect(store.success).toBeUndefined();
  expect(store.windows).toHaveLength(0);
});
it("recovers missing window metadata from a cover and uses Gemini when configured", async () => {
  vi.stubEnv("GEMINI_API_KEY", "fixture");
  const pdf = new PDFDocument();
  pdf.beginPage(100, 100).fillRect(5, 5, 50, 50);
  pdf.endPage();
  const bytes = pdf.close();
  const plugin = {
    discover: async () => [
      {
        ...sample,
        store: "Profi" as const,
        validFrom: "",
        validTo: "",
        pageImageUrls: [],
        pdf: bytes,
        contentHash: sha(bytes),
      },
    ],
  };
  const post = vi.mocked(postVision);
  const reply = (value: unknown) => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
    usageMetadata: { promptTokenCount: 200, candidatesTokenCount: 100 },
  });
  post
    .mockResolvedValueOnce(reply({ from: day, to: shift(day, 5) }))
    .mockResolvedValueOnce(reply({ food: [true] }))
    .mockResolvedValueOnce(reply({ items: [{ ...item, image_position: 1 }] }));
  expect(await syncStore("Profi", plugin)).toBe("OK");
  expect(post.mock.calls[0][0]).toContain("generativelanguage.googleapis.com");
  const info = dashboard().info.find((s) => s.store === "Profi")!;
  expect(info.windows[0].start).toBe(day);
  expect(info.success?.cost).toBeGreaterThan(0);
});

it("decodes a cover without Vision and traces the second image across skipped pages", async () => {
  const pdf = new PDFDocument();
  for (let n = 0; n < 6; n++) {
    pdf.beginPage(200, 300).fillRect(5, 5, 10 + n, 20);
    pdf.endPage();
  }
  const bytes = pdf.close();
  const catalog = {
    ...sample,
    store: "Kaufland" as const,
    sourceUrl: "https://www.kaufland.ro/",
    pdfUrl: "https://www.kaufland.ro/catalog.pdf",
    pageImageUrls: [],
    labels: ["", "", "Scule"],
    pdf: bytes,
    contentHash: sha(bytes),
  };
  const preview = await inspectPage(catalog, AbortSignal.timeout(5000));
  expect(preview.pages).toBe(6);
  expect(preview.previewHash).toMatch(/^[a-f0-9]{64}$/);
  expect(postVision).not.toHaveBeenCalled();
  vi.stubEnv("OPENAI_API_KEY", "fixture");
  const reply = (value: unknown) => ({ choices: [{ message: { content: JSON.stringify(value) } }] });
  vi.mocked(postVision)
    .mockResolvedValueOnce(reply({ food: [false, true, false, false, true, false] }))
    .mockResolvedValueOnce(
      reply({
        items: [
          { ...item, image_position: 2 },
          { ...item, brand: "Wrong", image_position: 3 },
        ],
      }),
    );
  expect(await syncStore("Kaufland", { discover: async () => [catalog] })).toBe("OK");
  const results = feed({ allowDemo: false }).data.filter((o) => o.store === "Kaufland");
  expect(results).toHaveLength(1);
  expect(results[0].source).toEqual({ url: catalog.pdfUrl + "#page=5", page: 5, catalogHash: sha(bytes) });
});
