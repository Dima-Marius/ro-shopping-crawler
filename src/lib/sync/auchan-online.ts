import { today } from "../catalog";
import { printedRange } from "./manifest";
import { normalize } from "../pricing";
import { z } from "zod";
import { pack, decimal, fold, type Observation } from "./prices";
import { collect, onlineId, splitPack, storefront, type Text } from "./storefront";

const product = z.object({
  "@type": z.literal("Product"),
  "@id": z.string().regex(/^https:\/\/www\.auchan\.ro\/[\w-]+\/p$/),
  name: z.string(),
  offers: z.object({
    offers: z.tuple([
      z.object({
        price: z.number().positive(),
        priceCurrency: z.literal("RON"),
        seller: z.object({ name: z.literal("Auchan Romania") }),
        availability: z.string().regex(/^https?:\/\/schema\.org\/InStock$/),
      }),
    ]),
  }),
});

export function vegetablePage(html: string) {
  const cards = [...html.matchAll(/<section aria-label="Produs[^>]*>[\s\S]*?<\/section>/g)].map((m) => m[0]);
  const rows: Observation[] = [];
  for (const [, raw] of html.matchAll(
    /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
  )) {
    const list = JSON.parse(raw);
    if (list["@type"] !== "ItemList") continue;
    for (const entry of list.itemListElement) {
      const parsed = product.safeParse(entry.item);
      if (!parsed.success) continue;
      const p = parsed.data,
        url = p["@id"],
        price = p.offers.offers[0].price;
      const card = cards.find((s) => s.includes('href="' + new URL(url).pathname + '"'));
      if (!card || !card.includes('aria-label="Produs' + p.name + '"')) continue;
      const text = fold(card.replace(/<[^>]*>/g, " ")).replace(/\s*,\s*/g, ",");
      const match = text.match(/in stoc (\d+,\d\d) lei (\d+,\d\d) lei\/kg adauga in cos/);
      if (!match || price !== decimal(match[1])) continue;
      // A weighted 1 kg listing is a per-kg estimate. Do not assign arbitrary
      // weights to pieces or convert smaller estimated packs to fixed sizes.
      const kg = p.name.match(/^([^,]+),\s*\+\/-\s*1\s*kg$/i);
      const pack = kg ? { name: kg[1], size: "per kg" } : !p.name.includes("+/-") && splitPack(p.name);
      if (!pack || !onlineId(pack.name, "kg")) continue;
      rows.push({ ...pack, price, unitLei: decimal(match[2]), url, page: 1 });
    }
  }
  return rows;
}

export async function auchanOnline(src: string, get: Text) {
  const html = await get(src);
  const links = [
    ...html.matchAll(
      /href="(?:https:\/\/www\.auchan\.ro)?(\/fructe-si-legume\/legume-proaspete\/(?:castraveti|rosii|cartofi|ceapa-si-usturoi|varza-broccoli-si-conopida|ardei)\/c)"/g,
    ),
  ].map((m) => m[1]);
  const rows = await collect([...new Set(links)], async (path) =>
    vegetablePage(await get(new URL(path, src).href)),
  );

  const deals: Observation[] = [];
  try {
    await collect(await departments(get), async (id) => {
      for (let page = 1; page <= 51; page++) {
        const start = (page - 1) * 50;
        const url =
          "https://www.auchan.ro/api/catalog_system/pub/products/search?fq=productClusterIds:4566&fq=C:/" +
          id +
          "/&_from=" +
          start +
          "&_to=" +
          (start + 49);
        const batch = z.array(z.unknown()).parse(JSON.parse(await get(url)));
        deals.push(...auchanPromotions(batch, page));
        if (batch.length < 50) break;
        if (page === 51) throw Error("Auchan · limită paginare");
      }
      return [];
    });
    return [storefront("Auchan online", src, [...rows, ...deals])];
  } catch (e) {
    return [{ ...storefront("Auchan online", src, [...rows, ...deals]), warning: String(e) }];
  }
}

// The public /promotii collection uses VTEX cluster 4566. Partition by the
// retailer's own top-level departments to stay within VTEX pagination bounds.
async function departments(get: Text) {
  const tree = z
    .array(z.object({ id: z.number().int().positive(), name: z.string() }))
    .parse(JSON.parse(await get("https://www.auchan.ro/api/catalog_system/pub/category/tree/1")));
  return tree.filter((c) => !/offline|servicii|excludere/i.test(c.name)).map((c) => c.id);
}
const promotion = z.object({
  productName: z.string(),
  link: z.string().regex(/^https:\/\/www\.auchan\.ro\/[\w-]+\/p$/),
  productClusters: z.object({ "4566": z.string().regex(/promotii/i) }),
  categories: z.array(z.string()),
  "Nume unitate": z.tuple([z.enum(["kg", "l", "buc"])]),
  "Cantitate unitate": z.tuple([z.string().regex(/^\d+(?:[.,]\d+)?$/)]),
  items: z.tuple([
    z.object({
      measurementUnit: z.literal("un"),
      unitMultiplier: z.literal(1),
      images: z.array(z.object({ imageUrl: z.string() })).optional(),
      sellers: z.tuple([
        z.object({
          sellerName: z.literal("Auchan Romania"),
          commertialOffer: z.object({
            IsAvailable: z.literal(true),
            AvailableQuantity: z.number().positive(),
            Price: z.number().positive(),
            ListPrice: z.number().positive(),
            PriceWithoutDiscount: z.number().positive(),
            DiscountHighLight: z.tuple([]),
            Teasers: z.tuple([]),
            PromotionTeasers: z.tuple([]),
          }),
        }),
      ]),
    }),
  ]),
});
export function auchanPromotions(batch: unknown[], page: number, catalogCluster?: string) {
  const schema = catalogCluster
    ? promotion.extend({ productClusters: z.record(z.string(), z.string()) })
    : promotion;
  const rows: Observation[] = [];
  for (const entry of batch) {
    const result = schema.safeParse(entry);
    if (!result.success) continue;
    const p = result.data,
      i = p.items[0],
      o = i.sellers[0].commertialOffer;
    if (
      o.Price !== o.PriceWithoutDiscount ||
      (catalogCluster
        ? !/^Catalog Auchan(?: \d+)? - Oferte$/i.test(
            (p.productClusters as Record<string, string>)[catalogCluster] ?? "",
          ) || o.Price > o.ListPrice
        : o.Price >= o.ListPrice) ||
      p.categories.some((c) => /\/tutun\//i.test(c))
    )
      continue;
    const [unit] = p["Nume unitate"],
      [qty] = p["Cantitate unitate"];
    if (!decimal(qty) || /myclub|cu card|cupon|\+\/-|aprox\.|gratis/i.test(p.productName)) continue;
    const imageUrl = i.images?.[0]?.imageUrl.split("?")[0];
    const label = splitPack(p.productName);
    const size = qty + " " + unit;
    // Keep model numbers, bundles and specifications intact on the offer.
    // Only simple packs in food aisles can match recipes.
    const simple = label && pack(label.size),
      amount = pack(size);
    let same = false;
    if (simple && amount) {
      try {
        const a = normalize(simple.pack_quantity, simple.pack_unit),
          b = normalize(amount.pack_quantity, amount.pack_unit);
        same = a.unit === b.unit && a.size === b.size;
      } catch {
        continue;
      }
    }
    const food = p.categories.some((c) =>
      /^\/(?:Fructe si Legume|Lactate si oua|Bacanie|Carne si peste|Brutarie)/i.test(c),
    );
    rows.push({
      name: same && label ? label.name : p.productName,
      size,
      page,
      url: p.link,
      price: o.Price,
      markdown: {
        regular: o.ListPrice,
        percent: Math.round(100 * (1 - o.Price / o.ListPrice)),
        imageUrl,
        skipRecipe: !food || !same,
      },
    });
  }
  return rows;
}

// The storefront can switch to a new national edition before the embedded
// flipbook. Bind the dates to the specific Top Deals link, never /promotii.
export function campaignWindow(html: string) {
  const banner = html.match(
    /Ofertă valabilă în perioada\s+(\d{1,2})\s*[-–]\s*(\d{1,2})\s+(\p{L}+)\s+(20\d\d),[^<]*<\/div>\s*<\/div>\s*<a [^>]*href="\/catalog-auchan\/oferte-promo"/iu,
  );
  if (!banner) return;
  const month =
    "ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie noiembrie decembrie"
      .split(" ")
      .indexOf(banner[3].toLowerCase()) + 1;
  const date = (day: string) => day.padStart(2, "0") + "." + String(month).padStart(2, "0") + "." + banner[4];
  return printedRange(date(banner[1]) + " - " + date(banner[2]));
}
export async function auchanTopDeals(get: Text) {
  const window = campaignWindow(await get("https://www.auchan.ro/"));
  if (!window || window.validFrom > today() || window.validTo < today())
    throw Error("Auchan · perioadă Top Deals neconfirmată");
  const url = "https://www.auchan.ro/catalog-auchan/oferte-promo";
  const page = await get(url);
  const ids = new Set(
    [...page.matchAll(/"mapField":"productClusterIds","queryField":"(\d+)"/g)].map((m) => m[1]),
  );
  if (ids.size !== 1 || !page.includes("Top Deals")) throw Error("Auchan · colecție neconfirmată");
  const [cluster] = ids;
  const rows = [];
  for (let n = 0; n < 50; n++) {
    const batch = z
      .array(z.unknown())
      .max(50)
      .parse(
        JSON.parse(
          await get(
            "https://www.auchan.ro/api/catalog_system/pub/products/search?fq=productClusterIds:" +
              cluster +
              "&_from=" +
              n * 50 +
              "&_to=" +
              (n * 50 + 49),
          ),
        ),
      );
    for (const { markdown, ...p } of auchanPromotions(batch, n + 1, cluster)) {
      if (!markdown) continue;
      rows.push({
        ...p,
        ...markdown,
        ...(p.price === markdown.regular ? { catalogPrice: true as const } : {}),
        from: window.validFrom,
        to: window.validTo,
      });
    }
    if (batch.length < 50) return [storefront("Auchan", url, rows)];
  }
  throw Error("Auchan · colecție incompletă");
}
