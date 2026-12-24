import { z } from "zod";
import { ids, ingredients, type Id } from "../catalog";
import { iso } from "./manifest";
import { collect, onlineId, queries, searchTerms, storefront, type Listing, type Text } from "./storefront";

const ron = z.object({ currency: z.literal("RON"), full: z.number().positive() });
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

export function sezamoPage(html: string, expected: Id) {
  const data = queries(html);
  const hits = data.find((q) => q.queryKey[0] === "searchWithMetadata")?.state.data;
  if (!html.includes("Zona București")) throw Error("Sezamo · zona de livrare nu este București");
  const rows: Listing[] = [];
  for (const raw of z.object({ productList: z.array(z.unknown()) }).parse(hits).productList) {
    const parsed = product.safeParse(raw);
    if (!parsed.success) continue;
    const p = parsed.data;
    const id = onlineId(p.productName, p.unit);
    if (
      id !== expected ||
      departments[ingredients[id].category] !== String(p.categories.find((c) => c.level === 0)?.id) ||
      p.categories.some((c) => /muraturi|gatite|mezeluri|condimente/.test(c.nameId)) ||
      !p.baseLink.startsWith(p.productId + "-") ||
      !html.includes('href="/' + p.baseLink + '"')
    )
      continue;
    const base = {
      name: p.productName,
      size: p.textualAmount,
      page: 1,
      url: "https://www.sezamo.ro/" + p.baseLink,
    };
    const active = p.sales.filter((s) => s.active);
    if (!active.length) {
      rows.push({ ...base, price: p.price.full, unitLei: p.pricePerUnit.full });
      continue;
    }
    const promo = sale.safeParse(active[0]);
    if (active.length !== 1 || !promo.success) continue;
    const s = promo.data;
    if (s.originalPrice.full !== p.price.full) continue;
    const from = iso(s.startedAt),
      to = iso(s.endsAt);
    // The card displays the calendar end day. Time strings have no UTC offset.
    const expiry = to.slice(8) + "/" + to.slice(5, 7);
    const card = html.match(new RegExp('<a [^>]*href="/' + p.baseLink + '"[^>]*>'))?.[0];
    if (!from || !to || !card?.includes("până la " + expiry)) continue;
    rows.push({
      ...base,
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

export async function sezamo(src: string, get: Text) {
  const rows = await collect(ids, async (id) => {
    const params = new URLSearchParams({ q: searchTerms[id], companyId: "1" });
    return sezamoPage(await get(src + "?" + params), id);
  });
  return [storefront("Sezamo", src, rows)];
}
