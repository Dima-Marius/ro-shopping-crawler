import { z } from "zod";
import { today } from "../catalog";
import { iso } from "./manifest";
import { decimal, fold, validWindow } from "./prices";
import { collect, onlineId, queries, splitPack, storefront, type Listing, type Text } from "./storefront";

const campaign = z.object({
  code: z.string().regex(/^[a-z0-9_-]+$/),
  startsAt: z.string(),
  endsAt: z.string(),
});
const pageSchema = z.object({
  type: z.literal("products"),
  payload: campaign.extend({
    page: z.number().int().positive(),
    pages: z.number().int().min(1).max(20),
    items: z.array(z.unknown()),
  }),
});
const product = z.object({
  name: z.string(),
  brand: z.string().nullable(),
  slug: z.string().regex(/^\d+-[a-z0-9-]+$/),
  isAvailable: z.literal(true),
  maxAvailableQuantity: z.number().positive(),
  currencyCode: z.literal("RON"),
  price: z.number().positive(),
  originalPrice: z.number().positive(),
  unitPriceLabel: z.string(),
  isGift: z.literal(false),
  geniusPrice: z.null(),
  saveMe: z.null(),
  bmsmInfo: z.null().optional(),
  activePromotion: z.object({ code: z.string(), name: z.literal("Preț redus"), targetQuantity: z.null() }),
  label: z.object({ text: z.string() }),
  breadcrumbs: z.array(z.object({ code: z.string() })),
});

export function freshfulPage(html: string, code: string, page: number) {
  const { payload: p } = pageSchema.parse(
    queries(html).find((q) => q.queryKey[0] === "promotion")?.state.data,
  );
  const from = iso(p.startsAt),
    to = iso(p.endsAt);
  if (p.page !== page || p.code !== code || !validWindow({ validFrom: from, validTo: to }))
    throw Error("Freshful · pagina sau perioada nu corespunde campaniei");
  const rows: Listing[] = [];
  for (const item of p.items) {
    const parsed = product.safeParse(item);
    if (!parsed.success) continue;
    const x = parsed.data;
    const label = splitPack(x.name),
      unit = fold(x.unitPriceLabel).match(/^(\d+[.,]\d\d) lei\/(kg|l|buc)$/);
    const pct = x.label.text.match(/^-(\d{1,2})%$/);
    if (
      !label ||
      !unit ||
      !pct ||
      x.activePromotion.code !== code ||
      !html.includes('href="/p/' + x.slug + '"')
    )
      continue;
    const id = onlineId(label.name, unit[2]);
    // Exclude frozen foods, ready meals, snacks, baby food, pet food, etc.
    if (!id || !["1", "2", "3", "4", "8", "9"].includes(x.breadcrumbs[0]?.code)) continue;
    rows.push({
      ...label,
      brand: x.brand ?? "",
      price: x.price,
      regular: x.originalPrice,
      percent: Number(pct[1]),
      unitLei: decimal(unit[1]),
      from,
      to,
      page,
      url: "https://www.freshful.ro/p/" + x.slug,
    });
  }
  return { rows, pages: p.pages, from, to };
}

export async function freshful(src: string, get: Text) {
  const hub = await get(src);
  const state = queries(hub);
  const all = z.array(campaign).parse(state.find((q) => q.queryKey[0] === "promotions")?.state.data);
  const firstPage = pageSchema.safeParse(state.find((q) => q.queryKey[0] === "promotion")?.state.data);
  const campaigns = all.filter(
    (p) =>
      /^(?:promo-campanie-hot|bunatatile-saptamanii|oferte-bacanie|incredible-discounts)\b/.test(p.code) &&
      !/genius/.test(p.code) &&
      iso(p.startsAt) <= today() &&
      today() <= iso(p.endsAt),
  );
  if (!campaigns.length || campaigns.length > 8)
    throw Error("Freshful · lista campaniilor nu a fost confirmată");
  const rows: Listing[] = [];
  for (const c of campaigns) {
    const base = src + "/" + c.code;
    const first = freshfulPage(
      firstPage.success && firstPage.data.payload.code === c.code ? hub : await get(base),
      c.code,
      1,
    );
    if (first.from !== iso(c.startsAt) || first.to !== iso(c.endsAt))
      throw Error("Freshful · perioadă modificată");
    rows.push(
      ...first.rows,
      ...(await collect(
        Array.from({ length: first.pages - 1 }, (_, i) => i + 2),
        async (n) => {
          const next = freshfulPage(await get(base + "/p" + n), c.code, n);
          if (next.pages !== first.pages || next.from !== first.from || next.to !== first.to)
            throw Error("Freshful · campanie modificată în timpul importului");
          return next.rows;
        },
      )),
    );
  }
  return [storefront("Freshful", src, rows)];
}
