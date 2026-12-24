import { z } from "zod";
import { decimal, fold, type Observation } from "./prices";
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
  return [storefront("Auchan online", src, rows)];
}
