import { z } from "zod";
import { today, ids, ingredients, type Id } from "../catalog";
import { iso } from "./manifest";
import { onlineId, queries, searchTerms, storefront, type Listing, type Text } from "./storefront";

const ron = z.object({
  currency: z.literal("RON"),
  full: z.number().positive(),
});
const sale = z.object({
  active: z.literal(true),
  type: z.literal("sale"),
  price: ron,
  priceForUnit: ron,
  originalPrice: ron,
  discountPercentage: z.number(),
  startedAt: z.string(),
  endsAt: z.string(),
  multipackNeedAmount: z.null(),
  codeActivationId: z.null(),
  welcomePrice: z.literal(false),
  multiProductPromoId: z.null(),
  mealDeal: z.null(),
  soonExpirationType: z.null(),
  relatedMealDeals: z.array(z.unknown()).max(0),
  silent: z.literal(false),
});
const product = z.object({
  imgPath: z.string().optional(),
  productName: z.string(),
  productId: z.number().int(),
  baseLink: z.string().regex(/^\d+-[a-z0-9-]+$/),
  textualAmount: z.string(),
  unit: z.string(),
  price: ron,
  pricePerUnit: ron,
  companyId: z.literal(1),
  inStock: z.literal(true),
  archived: z.literal(false),
  premiumOnly: z.literal(false),
  immediateConsumption: z.literal(false),
  unavailabilityReason: z.null(),
  deliveryRestriction: z.null(),
  semicaliber: z.literal(false),
  maxBasketAmount: z.number().positive(),
  categories: z.array(z.object({ id: z.number(), level: z.number(), nameId: z.string() })),
  sales: z.array(z.looseObject({ active: z.boolean() })),
});
const departments = {
  Carne: "628",
  Lactate: "631",
  Cămară: "632",
  "Legume & Fructe": "627",
  Brutărie: "626",
};

export function sezamoPage(html: string, expected?: Id) {
  const data = queries(html);
  const hits = data.find((q) => q.queryKey[0] === "searchWithMetadata")?.state.data;
  if (!html.includes("Zona București")) throw Error("Sezamo · zona de livrare nu este București");
  const rows: Listing[] = [];
  for (const raw of z.object({ productList: z.array(z.unknown()) }).parse(hits).productList) {
    const parsed = product.safeParse(raw);
    if (!parsed.success) continue;
    const p = parsed.data;
    const id = onlineId(p.productName, p.unit);
    const recipeMatch =
      !!id &&
      departments[ingredients[id].category] === String(p.categories.find((c) => c.level === 0)?.id) &&
      !p.categories.some((c) => /muraturi|gatite|mezeluri|condimente/.test(c.nameId));
    if (!p.baseLink.startsWith(p.productId + "-") || !html.includes('href="/' + p.baseLink + '"')) continue;
    const base = {
      name: p.productName,
      size: p.textualAmount,
      page: 1,
      url: "https://www.sezamo.ro/" + p.baseLink,
    };
    const active = p.sales.filter((s) => s.active);
    if (!active.length) {
      if (recipeMatch && id === expected)
        rows.push({
          ...base,
          price: p.price.full,
          unitLei: p.pricePerUnit.full,
        });
      continue;
    }
    const promo = sale.safeParse(active[0]);
    if (active.length !== 1 || !promo.success) continue;
    const s = promo.data;
    if (s.originalPrice.full !== p.price.full) continue;
    const from = iso(s.startedAt),
      to = iso(s.endsAt);
    // The card displays the calendar end day. Time strings have no UTC offset.
    const expiry = new RegExp(
      "până la 0?" + Number(to.slice(8)) + "/0?" + Number(to.slice(5, 7)) + "(?![0-9])",
    );
    const card = html.match(new RegExp('<a [^>]*href="/' + p.baseLink + '"[^>]*>'))?.[0];
    if (!from || !to || !card || !expiry.test(card)) continue;
    rows.push({
      ...base,
      skipRecipe: !recipeMatch,
      rateUnit: p.unit,
      imageUrl: p.imgPath ? "https://cdn.sezamo.ro" + p.imgPath : undefined,
      price: s.price.full,
      regular: s.originalPrice.full,
      percent: s.discountPercentage,
      unitLei: s.priceForUnit.full,
      from,
      to,
    });
  }
  return rows;
}

// Department cards expose only the end of a sale. Keep these out of the
// dated feed and defer to a full search record for the same product.
const departmentCard = z.object({
  productId: z.number().int().positive(),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  textualAmount: z.string(),
  weightedItem: z.literal(false),
  archived: z.literal(false),
  stock: z.object({
    availabilityStatus: z.literal("AVAILABLE"),
    maxAvailableAmount: z.number().positive(),
  }),
  prices: z.object({
    originalPrice: z.number().positive(),
    salePrice: z.number().positive(),
    unitPrice: z.number().positive(),
    saleValidTill: z.string(),
    currency: z.literal("RON"),
    saleText: z.string(),
  }),
  badges: z
    .array(
      z.object({
        position: z.literal("PRICE"),
        text: z.string(),
        link: z.null(),
      }),
    )
    .length(1),
});
export function departmentOffers(html: string, day = today()) {
  if (!html.includes("Zona București")) return [];
  const rows: Listing[] = [];
  for (const q of queries(html)) {
    if (q.queryKey[0] !== "productCardsInfosLoading" || !Array.isArray(q.state.data)) continue;
    for (const item of q.state.data) {
      const parsed = departmentCard.safeParse(item);
      if (!parsed.success) continue;
      const x = parsed.data,
        p = x.prices,
        link = "/" + x.productId + "-" + x.slug;
      const to = iso(p.saleValidTill),
        pct = p.saleText.match(/^-(\d{1,2}) %$/)?.[1];
      if (!pct || to < day || p.salePrice >= p.originalPrice) continue;
      const caption = p.saleText + " până la " + Number(to.slice(8)) + "/" + Number(to.slice(5, 7));
      const card = html.match(new RegExp('<a [^>]*href="' + link + '"[^>]*>'))?.[0];
      if (x.badges[0].text !== caption || !card?.includes(caption)) continue;
      rows.push({
        name: x.name,
        size: x.textualAmount,
        page: 1,
        price: p.salePrice,
        unitLei: p.unitPrice,
        url: "https://www.sezamo.ro" + link,
        markdown: {
          regular: p.originalPrice,
          percent: Number(pct),
          skipRecipe: true,
        },
      });
    }
  }
  return rows;
}

export async function sezamo(src: string, get: Text) {
  const terms = new Map<string, Id | undefined>(ids.map((id) => [searchTerms[id], id]));
  // Search cards expose full dates. Department cards only show an end date.
  // Limit request rate and let a failed refresh preserve the previous snapshot.
  const menu = queries(await get(new URL(src).origin + "/")).find(
    (q) => q.queryKey[0] === "navigationCategories",
  )?.state.data;
  const groups = z
    .object({
      items: z.array(z.object({ name: z.string(), link: z.string() })),
    })
    .parse(menu).items;
  for (const g of groups) if (/^\/c\d+-/.test(g.link)) terms.set(g.name.toLowerCase(), undefined);
  for (const term of [
    "cafea",
    "ciocolata",
    "suc",
    "apa minerala",
    "detergent",
    "fructe",
    "branza",
    "salam",
    "bere",
    "vin",
    "peste",
    "biscuiti",
    "carne de porc",
    "inghetata",
    "sampon",
    "sapun",
    "cereale",
    "chips",
    "patiserie",
    "legume",
    "iaurt",
    "dulciuri",
    "conserve",
    "scutece",
    "masline",
    "nuci",
    "ceai",
  ])
    if (!terms.has(term)) terms.set(term, undefined);
  const rows: Listing[] = [];
  for (const [term, id] of terms) {
    await new Promise((resolve) => setTimeout(resolve, 850));
    const params = new URLSearchParams({ q: term, companyId: "1" });
    try {
      rows.push(...sezamoPage(await get(src + "?" + params), id));
    } catch (e) {
      if (!rows.length) throw e;
      return [{ ...storefront("Sezamo", src, rows), warning: String(e) }];
    }
  }
  const known = new Set(rows.map((r) => r.url));
  for (const group of groups) {
    if (!/^\/c\d+-[a-z0-9-]+$/.test(group.link)) continue;
    await new Promise((resolve) => setTimeout(resolve, 850));
    try {
      const cards = departmentOffers(await get(new URL(group.link, src).href));
      rows.push(...cards.filter((r) => !known.has(r.url)));
    } catch (e) {
      if (String(e).includes("429")) return [{ ...storefront("Sezamo", src, rows), warning: String(e) }];
      // A department may have no public listings. Search results remain valid.
    }
  }
  return [storefront("Sezamo", src, rows)];
}
