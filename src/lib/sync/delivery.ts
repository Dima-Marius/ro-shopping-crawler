import { z } from "zod";
import { ids, type Id } from "../catalog";
import { decimal, type Observation } from "./prices";
import { collect, onlineId, searchTerms, splitPack, storefront, type Text } from "./storefront";

// The generic Bringo storefront may choose another city. Check the actual
// branch on every card and never use shipping campaign dates as price dates.
export function bringoPage(html: string, expected: Id) {
  const out: Observation[] = [];
  if (!/Splaiul Independen[tț]ei 210-210B, Bucure[sș]ti/i.test(html))
    throw Error("Bringo · adresă neconfirmată pentru Carrefour Orhideea");
  for (const card of html.split('<div class="box-product"').slice(1)) {
    const name = card.match(/class="bringo-product-name"\s*>\s*([^<>]+)<\/a>/)?.[1]?.trim();
    const href = card.match(/href="(\/ro\/carrefour_orhideea\/products\/[\w-]+\/(\d+))"/);
    const price = card.match(/class="bringo-product-price">\s*(\d+,\d\d)\s*RON\s*<\/div>/)?.[1];
    if (
      !name ||
      !href ||
      !price ||
      !card.includes('"storeName": "Carrefour Orhideea"') ||
      !card.includes('data-product-id="' + href[2] + '"') ||
      !card.includes('data-cnstrc-item-name="' + name + '"') ||
      !card.includes("js-add-to-cart-btn") ||
      /data-type=|campaign-product|disabled=|al \d|afg|cupon|la achizitie/i.test(card)
    )
      continue;
    const value = decimal(price);
    if (value !== Number(card.match(/data-cnstrc-item-price="([\d.]+)"/)?.[1])) continue;
    const label = splitPack(
      name.replaceAll("&quot;", '"').replaceAll("&#039;", "'").replaceAll("&amp;", "&"),
    );
    if (!label || onlineId(label.name) !== expected) continue;
    out.push({ ...label, price: value, url: "https://www.bringo.ro" + href[1], page: 1 });
  }
  return out;
}

export async function bringo(src: string, get: Text) {
  const rows = await collect(ids, async (id) => {
    const params = new URLSearchParams({ "criteria[search][value]": searchTerms[id], limit: "40" });
    return bringoPage(await get(src + "?" + params), id);
  });
  return [storefront("Bringo", src, rows)];
}

const item = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  name: z.string(),
  price: z.number().int().positive(),
  disabled_info: z.null(),
  is_wolt_plus_only: z.literal(false),
  min_quantity_per_purchase: z.null(),
  restrictions: z.array(z.unknown()).max(0),
  options: z.array(z.unknown()).max(0),
  unit_info: z.string().nullable(),
  unit_price: z
    .object({
      base: z.literal(1),
      unit: z.enum(["kilogram", "litre", "piece"]),
      price: z.number().positive(),
    })
    .nullable(),
  sell_by_weight_config: z
    .object({
      price_per_kg: z.number(),
      input_type: z.literal("grams"),
      grams_per_step: z.number().positive(),
    })
    .nullable(),
});

export function woltPage(html: string, venue: string) {
  const raw = html.match(/<script[^>]+class="query-state"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  const slug = new URL(venue).pathname.split("/").pop();
  if (!raw || !html.includes('"currency":"RON"')) throw Error("Wolt · prețuri indisponibile");
  const queries = JSON.parse(raw).queries as {
    queryKey: string[];
    state: { data: { pages: { items: unknown[] }[] } };
  }[];
  const result = queries.find(
    (q) => q.queryKey[0] === "venue-assortment" && q.queryKey[1] === "category" && q.queryKey[2] === slug,
  );
  if (!result) throw Error("Wolt · locația Profi nu a fost confirmată");
  const rows: Observation[] = [];
  const path = new URL(venue).pathname;
  const links = new Map(
    [...html.matchAll(/href="([^"?]+-itemid-([a-f0-9]{24}))"/g)]
      .filter((m) => m[1].startsWith(path + "/"))
      .map((m) => [m[2], m[1]]),
  );
  for (const rawItem of result.state.data.pages.flatMap((p) => p.items)) {
    const parsed = item.safeParse(rawItem);
    if (!parsed.success) continue;
    const x = parsed.data,
      href = links.get(x.id);
    if (!href) continue;
    const base = { name: x.name, url: "https://wolt.com" + href, price: x.price / 100, page: 1 };
    const weight = x.sell_by_weight_config;
    if (
      weight &&
      weight.price_per_kg === x.price &&
      1000 % weight.grams_per_step === 0 &&
      onlineId(x.name, "kg")
    ) {
      rows.push({ ...base, size: "per kg" });
    } else if (
      !weight &&
      x.unit_info &&
      x.unit_price &&
      onlineId(x.name, { kilogram: "kg", litre: "l", piece: "buc" }[x.unit_price.unit])
    ) {
      rows.push({ ...base, size: x.unit_info, unitLei: x.unit_price.price / 100 });
    }
  }
  return rows;
}

export async function wolt(src: string, get: Text) {
  const path = new URL(src).pathname;
  const links = [
    ...(await get(src)).matchAll(
      /href="([^"]+\/items\/(?:fructe-si-legume|lactate-branzeturi-si-oua|macelarie-si-peste|bacanie|brutarie-patiserie-cofetarie)-\d+)"/g,
    ),
  ]
    .map((m) => m[1])
    .filter((h) => h.startsWith(path + "/items/"));
  const rows = await collect([...new Set(links)].slice(0, 5), async (href) =>
    woltPage(await get("https://wolt.com" + href), src),
  );
  return [storefront("Wolt", src, rows)];
}
