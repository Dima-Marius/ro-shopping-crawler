import { it, expect, vi } from "vitest";
import { profi, profiPage } from "../src/lib/sync/profi";
import { pennyMatch } from "../src/lib/sync/penny-image";
import { campaignWindow, auchanTopDeals } from "../src/lib/sync/auchan-online";
import { allowed } from "../src/lib/sync/http";
import { checked } from "../src/lib/sync/prices";

const label = "Săpun lichid Protex fresh / ultra 250ml 51,96/1L 18,99 ** 1299 lei -31%";
it("validates the Profi unit price, both printed amounts and the percentage", () => {
  expect(profiPage(label, 3, "source")).toMatchObject([
    { name: "Săpun lichid Protex fresh / ultra", price: 12.99, regular: 18.99, page: 3 },
  ]);
  for (const invalid of [
    "Doar cu " + label,
    label.replace("51,96", "50,96"),
    label.replace("-31%", "-15%"),
    label.replace("1299", "1399"),
    "26.12-29.12.2026 " + label,
    label + " 18,98 **",
  ])
    expect(profiPage(invalid, 3, "source")).toEqual([]);
});
it("checks the public magazine and expires its prices independently of the player link", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2027-01-02T10:00Z"));
    const get = async (url: string) => {
      if (url.includes("www.profi.ro")) throw Error("HTTP 403");
      if (url.includes("authorization?"))
        return JSON.stringify({
          collection: { name: "Profi România" },
          signature: { u3q1qwa95e: "temporary" },
        });
      return JSON.stringify({
        properties: { hash: "u3q1qwa95e", status: "published", title: "Profi România" },
        pages: {
          order: ["cover", "inside"],
          data: {
            cover: { id: "cover", extractedText: "PREȚURI VALABILE ÎN PERIOADA 26.12.2026–03.01.2027" },
            inside: { id: "inside", extractedText: label },
          },
        },
      });
    };
    const [book] = await profi(get);
    expect(book.validFrom).toBe("2026-12-26");
    expect(checked(book, book.prices![0])?.data.price).toBe(1299);
    expect(JSON.stringify(book)).not.toContain("temporary");
    vi.setSystemTime(new Date("2027-01-04T10:00Z"));
    await expect(profi(get)).rejects.toThrow("expirată");
  } finally {
    vi.useRealTimers();
  }
});
it("requires a unique Penny inventory match and confirms the OCR price against the printed rate", () => {
  const product = { name: "MOGYI SEMINȚE DOVLEAC", size: "70 g" };
  const match = (products = [product], tag = "4,89", old = "6,19") =>
    pennyMatch(products, "MOGYI SEMINȚE 70 g 69,86 lei/kg", tag, old, "21", 15);
  expect(match()).toMatchObject({ page: 15, price: 4.89, regular: 6.19, percent: 21, skipRecipe: true });
  expect(match([product], "4,39")).toBeUndefined();
  expect(match([product, product])).toBeUndefined();
  expect(match([{ ...product, size: "70 ml" }])).toBeUndefined();
  expect(match([product], "4,89", "")).toMatchObject({ catalogPrice: true, regular: 4.89, percent: 0 });
  expect(allowed("Penny", "https://files.rewe.co.at.invalid/test")).toBe(false);
});
const banner =
  'Ofertă valabilă în perioada 2 - 12 ianuarie 2027, în limita stocului disponibil.</div></div><a target="_self" href="/catalog-auchan/oferte-promo">';
it("binds the Romanian date to the public Auchan collection only", () => {
  expect(campaignWindow(banner)).toEqual({ validFrom: "2027-01-02", validTo: "2027-01-12" });
  expect(campaignWindow(banner.replace("promo", "myclub"))).toBeUndefined();
  expect(campaignWindow(banner.replace("12 ianuarie", "31 februarie"))).toBeUndefined();
});
it("follows the advertised Auchan collection, excluding unrelated and loyalty products", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2027-01-04T10:00Z"));
    const item = (id: number, cluster: string, price: number) => ({
      productName: "Cafea 250 g",
      link: "https://www.auchan.ro/cafea-" + id + "/p",
      productClusters: { "3456": cluster },
      categories: ["/Bacanie/"],
      "Nume unitate": ["kg"],
      "Cantitate unitate": ["0.25"],
      items: [
        {
          measurementUnit: "un",
          unitMultiplier: 1,
          sellers: [
            {
              sellerName: "Auchan Romania",
              commertialOffer: {
                IsAvailable: true,
                AvailableQuantity: 1,
                Price: price,
                ListPrice: 25,
                PriceWithoutDiscount: price,
                DiscountHighLight: [],
                Teasers: [],
                PromotionTeasers: [],
              },
            },
          ],
        },
      ],
    });
    const [result] = await auchanTopDeals(async (u) => {
      if (u.endsWith(".ro/")) return banner;
      if (u.endsWith("oferte-promo")) return 'Top Deals "mapField":"productClusterIds","queryField":"3456"';
      expect(u).toContain("productClusterIds:3456");
      return JSON.stringify([
        item(1, "Catalog Auchan 2 - Oferte", 20),
        item(2, "Catalog Auchan 2 - Oferte", 25),
        item(3, "MyClub", 14),
      ]);
    });
    expect(result.prices).toHaveLength(2);
    expect(result.prices).toMatchObject([
      { price: 20, percent: 20, to: "2027-01-12" },
      { catalogPrice: true, price: 25 },
    ]);
  } finally {
    vi.useRealTimers();
  }
});
