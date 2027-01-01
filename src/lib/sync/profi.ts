import { z } from "zod";
import { today } from "../catalog";
import { printedRange, sha, type Catalog } from "./manifest";
import { decimal, pack, type Price } from "./prices";
import type { Text } from "./storefront";

const magazine = "https://www.profi.ro/revista/revista-profi-super/";
// The public embed linked by the store can outlive a site outage. Its
// identity is not evidence of freshness. Always verify the printed cover.
const published = "OTY3OENDRjZBRUQrdTNxMXF3YTk1ZQ==";
const issue = z.object({
  properties: z.object({
    hash: z.string(),
    status: z.literal("published"),
    title: z.string().regex(/Profi Rom[aâ]nia/i),
  }),
  pages: z.object({
    order: z.array(z.string()).min(1).max(100),
    data: z.record(z.string(), z.object({ id: z.string(), extractedText: z.string().max(50000) })),
  }),
});

export function profiPage(text: string, page: number, url: string) {
  const rows: Price[] = [];
  const body = text.replace(/\s+/g, " ").split(/Promoțiile prezentate/i)[0];
  // Shorter subcampaigns, app pricing and multibuys must not be assigned
  // the cover dates or the shelf price of a neighbouring item.
  if (/\d\d\.\d\d[-–]|\d\d\.\d\d\.20\d\d|valabil[aă] (?:doar|între)/i.test(body)) return rows;
  const source = body.replace(/LA VITRINA ASISTATĂ |PRODUS CONGELAT /g, "");
  for (const m of source.matchAll(
    /([\p{Lu}][\p{L} &/'’,-]{3,88}?)\s*\/?(\d+(?:,\d+)?(?:kg|g|ml|L)) (\d+,\d\d)\/1(kg|L)\b/gu,
  )) {
    const name = m[1].trim().replace(/\/$/, "").trim(),
      size = m[2],
      amount = pack(size);
    if (
      !amount ||
      !name.includes(" ") ||
      /^[A-ZĂȚȘÎÂ]{3,} |^[A-Z] |^\p{Lu}\p{Ll}+ \p{Ll}+$/u.test(name) ||
      /doar cu|doilea|campanie|^lei\b/i.test(name)
    )
      continue;
    const before = source.slice(Math.max(0, m.index - 36), m.index);
    const after = source.slice(m.index + m[0].length, m.index + m[0].length + 140);
    if (
      /doar cu[^.]*$|\d\+\d\s*$/i.test(before) ||
      /^(?:\s*(?:doar cu|al 2-lea|\d+ \d+ \d buc\. din campanie))/i.test(after)
    )
      continue;
    const unitLei = decimal(m[3]);
    const units = amount.pack_quantity / (/^(g|ml)$/.test(amount.pack_unit) ? 1000 : 1);
    const cents = Math.round(unitLei * units * 100);
    // Unit rate identifies the printed tag even when other columns intrude.
    // Do not infer the sale price if those digits are absent from this card.
    const printed = new RegExp(
      "(?:^|\\s)" + Math.floor(cents / 100) + " ?" + String(cents % 100).padStart(2, "0") + "(?=\\s|$)",
    );
    const local =
      before.slice(-20) + " " + after.split(/Oferta este valabilă|Reducerea nu se aplică|Doar cu/)[0];
    const position = local.search(printed);
    if (
      position < 0 ||
      !/\blei\b/.test(local.slice(Math.max(0, position - 8), position + 55)) ||
      /buc\. din campanie/.test(local.slice(position, position + 25))
    )
      continue;
    const price = cents / 100;
    const old = [...local.matchAll(/(\d+,\d\d) \*\*/g)].map((v) => decimal(v[1]));
    const cuts = [...local.matchAll(/-(\d{1,2})%/g)].map((v) => Number(v[1]));
    const pairs = old.flatMap((regular) =>
      cuts
        .filter((percent) => Math.abs(100 * (1 - price / regular) - percent) < 1.01)
        .map((percent) => ({ regular, percent })),
    );
    if (pairs.length !== 1) continue;
    rows.push({
      name: name.replace(/ lei /g, " "),
      size,
      unitLei,
      rateUnit: m[4],
      price,
      ...pairs[0],
      page,
      url,
    });
  }
  return rows;
}

export async function profi(get: Text): Promise<Catalog[]> {
  const html = await get(magazine).catch(() => "");
  const hash = decodeURIComponent(
    html.match(/player\.flipsnack\.com\/index\.html\?hash=([\w%=+-]+)/)?.[1] ?? published,
  );
  const ids = Buffer.from(hash, "base64")
    .toString()
    .match(/^(9678CCF6AED)\+([a-z0-9]+)$/i);
  if (!ids) throw Error("Profi · editor nerecunoscut");
  const player = "https://player.flipsnack.com/index.html?hash=" + encodeURIComponent(hash);
  // Use only the temporary access granted to an anonymous reader by the
  // public player. Never persist its query string or use it for other books.
  const access = JSON.parse(
    await get(
      "https://content-private.flipsnack.com/authorization?hash=" +
        encodeURIComponent(hash) +
        "&domain=player.flipsnack.com&getFeatures=1",
    ),
  );
  const grant = access.signature?.[ids[2]];
  if (typeof grant !== "string" || !grant || access.collection?.name !== "Profi România")
    throw Error("Profi · revistă indisponibilă");
  const book = issue.parse(
    JSON.parse(
      await get(
        "https://d3u72tnj701eui.cloudfront.net/" + ids[1] + "/collections/" + ids[2] + "/data.json?" + grant,
      ),
    ),
  );
  if (book.properties.hash !== ids[2]) throw Error("Profi · ediție neconfirmată");
  const pages = book.pages.order.map((id) => {
    const p = book.pages.data[id];
    if (p?.id !== id) throw Error("Profi · pagină lipsă");
    return p.extractedText;
  });
  const cover = pages[0].match(/PREȚURI VALABILE ÎN PERIOADA\s+([\d. –-]+)/i);
  const dates = cover && printedRange(cover[1]);
  if (!dates || dates.validTo < today()) throw Error("Profi · ediție expirată sau nedatată");
  const prices = pages.flatMap((text, i) => profiPage(text, i + 1, player + "&page=" + (i + 1)));
  return [
    {
      store: "Profi",
      sourceUrl: player,
      format: "structured",
      title: "Revista Profi",
      catalogId: ids[2],
      contentHash: sha(JSON.stringify(pages)),
      ...dates,
      prices,
      pageImageUrls: [],
      labels: [],
    },
  ];
}
