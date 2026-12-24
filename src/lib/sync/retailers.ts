import { today, type Store } from "../catalog";
import { allowed, load, type Load } from "./http";
import { iso, sha, type Catalog, type CatalogFetcher } from "./manifest";
import { identify, validWindow, type Price } from "./prices";
import { discoverAuchan } from "./auchan";

function catalog(
  store: Store,
  sourceUrl: string,
  format: Catalog["format"],
  data: Partial<Catalog>,
): Catalog {
  const c = {
    store,
    sourceUrl,
    format,
    catalogId: sourceUrl,
    title: "Catalog " + store,
    validFrom: "",
    validTo: "",
    labels: [],
    pageImageUrls: [],
    ...data,
  };
  return { ...c, contentHash: sha(JSON.stringify(c)) };
}

export function kaufland(html: string, url: string) {
  const found: Catalog[] = [];
  for (const [tag] of html.matchAll(/<[^<>]+data-download-url="[^"]+"[^<>]*>/gi)) {
    if (!/data-parameter="catalog"/i.test(tag)) continue;
    const pdfUrl = tag.match(/data-download-url="([^"]+)"/)?.[1];
    const dates = tag.match(/data-aa-detail="(\d{2}\.\d{2}\.\d{4})\s*[-–]\s*(\d{2}\.\d{2}\.\d{4})/);
    if (!pdfUrl || !allowed("Kaufland", pdfUrl) || !dates) continue;
    const validFrom = iso(dates[1]),
      validTo = iso(dates[2]);
    if (
      validFrom !== tag.match(/data-offer-start-date="([^"]+)"/)?.[1] ||
      !validWindow({ validFrom, validTo })
    )
      continue;
    found.push(catalog("Kaufland", url, "kaufland", { pdfUrl, catalogId: pdfUrl, validFrom, validTo }));
  }
  return found;
}

// Nuxt stores references as array indexes. Resolve only the required fields of
// visible product tiles, never evaluate scripts or expand the entire graph.
export function pennyPage(html: string, url: string, page: number) {
  const raw = html.match(/<script[^>]+id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!raw) throw Error("Penny · lipsesc datele produselor");
  const values: unknown[] = JSON.parse(raw);
  const rows: Price[] = [];
  const field = (data: unknown, key: string): unknown => {
    const ref = (data as Record<string, unknown> | null)?.[key];
    return typeof ref === "number" && Number.isInteger(ref) ? values[ref] : undefined;
  };
  const visible = new Set([...html.matchAll(/data-product-slug="([^"]+)"/g)].map((m) => m[1]));
  for (const product of values) {
    const slug = field(product, "slug"),
      name = field(product, "name");
    if (typeof slug !== "string" || !visible.has(slug) || typeof name !== "string" || !identify(name))
      continue;
    const price = field(product, "price"),
      regular = field(price, "regular");
    if (
      field(product, "published") !== true ||
      field(product, "bundleInfo") ||
      field(price, "loyalty") ||
      field(regular, "promotionQuantity") !== 1 ||
      field(regular, "promotionType") !== "FROM"
    )
      continue;
    const tags = field(regular, "tags");
    if (!Array.isArray(tags) || tags.some((t) => /card|loyal|multi|coupon/i.test(String(values[t]))))
      continue;
    const from = iso(field(price, "validityStart")),
      to = iso(field(price, "validityEnd"));
    if (!validWindow({ validFrom: from, validTo: to })) continue;
    const amount = field(product, "amount"),
      unit = field(product, "volumeLabelShort");
    rows.push({
      name,
      from,
      to,
      size: String(amount) + " " + String(unit),
      price: Number(field(regular, "value")) / 100,
      regular: Number(field(price, "crossed")) / 100,
      percent: -Number(field(price, "discountPercentage")),
      unitLei: Number(field(regular, "perStandardizedQuantity")) / 100,
      page,
      url,
    });
  }
  return rows;
}

async function penny(html: string, url: string, getText: (url: string) => Promise<string>) {
  let pages = [url],
    first = html;
  const category = html.match(/href="(\/categorie\/oferte-[^"?]+)"/i)?.[1];
  if (category) {
    const root = new URL(category, url).href;
    const group = await getText(root);
    const national = group.match(/href="(\/categorie\/[^"?]+pliant-national[^"?]*)"/i)?.[1];
    if (national) {
      const base = new URL(national, url);
      first = await getText(base.href);
      const numbers = [...first.matchAll(/href="([^"?]+)\?page=(\d+)"/g)]
        .filter((m) => m[1] === base.pathname)
        .map((m) => Number(m[2]));
      const count = Math.max(1, ...numbers);
      if (count > 20) throw Error("Prea multe pagini Penny");
      pages = Array.from({ length: count }, (_, i) => (i ? base.href + "?page=" + (i + 1) : base.href));
    }
  }
  const prices: Price[] = [];
  for (const [i, page] of pages.entries())
    prices.push(...pennyPage(i ? await getText(page) : first, page, i + 1));
  if (!prices.length) throw Error("Penny · nicio ofertă națională eligibilă");
  const validFrom = prices.map((p) => p.from!).sort()[0],
    validTo = prices
      .map((p) => p.to!)
      .sort()
      .at(-1)!;
  return [catalog("Penny", pages[0], "structured", { prices, validFrom, validTo })];
}

function publication(html: string) {
  const match = html.match(/\bvar data\s*=\s*(\{"id":.+\});\s*[\r\n]/);
  if (!match) throw Error("Lipsește publicația Publitas");
  return JSON.parse(match[1]);
}
function mega(html: string, url: string) {
  const pub = publication(html);
  const pdfUrl = pub.config?.downloadPdfUrl;
  if (!pdfUrl || !allowed("Mega Image", pdfUrl)) throw Error("Mega Image · lipsește PDF-ul oficial");
  return [
    catalog("Mega Image", url, "mega", { catalogId: String(pub.id), pdfUrl, title: "Revista Mega Image" }),
  ];
}

// Publitas flattens columns into a single string. A price pair must be
// contiguous with its discount AND its description. Never join across cards.
export function carrefourPage(text: string, page: number): Price[] {
  const rows: Price[] = [];
  if (
    /act for good|cu card|cupon|al doilea|la achizi|[0-9]\s*\+\s*[0-9]|exemplu:|valabil[eă]? (?:doar|între)/i.test(
      text,
    )
  )
    return rows;
  for (const m of text.matchAll(
    /(?:^|\n)-(\d{1,2})%\s+(\d{1,3})(?:LEI| )?(\d\d)(?:\s+LEI)?\s+(\d{1,3}) ?(\d\d)\s+LEI\s+([^\d%\n]+(?:\n[^\d%\n]+){0,2})\s+(\d+(?:[.,]\d+)?\s*(?:kg|g|ml|L|buc))(?=\s*(?:\n|$))/gi,
  )) {
    const name = m[6].replace(/\s+/g, " ").trim();
    if (identify(name))
      rows.push({
        name,
        price: Number(m[4] + m[5]) / 100,
        regular: Number(m[2] + m[3]) / 100,
        percent: Number(m[1]),
        page,
        size: m[7],
      });
  }
  return rows;
}
async function carrefour(html: string, getText: (url: string) => Promise<string>) {
  const data = html.match(/app\.allCatalogues\s*=\s*(\[.+?\]);/)?.[1];
  if (!data) throw Error("Carrefour · registrul lipsește");
  const found: Catalog[] = [];
  for (const row of JSON.parse(data)) {
    if (
      row.status !== 1 ||
      row.store_type_id !== 1 ||
      !row.regions?.includes("bucuresti") ||
      !/\bfood\b|alimentar|săptămân|hipermarket/i.test(row.title) ||
      /non.?food/i.test(row.title)
    )
      continue;
    const validFrom = iso(row.start_date),
      validTo = iso(row.end_date);
    if (!validWindow({ validFrom, validTo }) || validTo < today() || found.length >= 3) continue;
    const url = row.catalog_link,
      pub = publication(await getText(url));
    if (String(pub.id) !== String(row.id_publitas) || pub.numPages > 100)
      throw Error("Catalog Carrefour neconfirmat");
    const api = new URL("/" + pub.slug + "/spreads.json", url);
    api.searchParams.set("version", pub.cacheToken);
    const spreads = JSON.parse(await getText(api.href));
    const pageImageUrls: string[] = [],
      prices: Price[] = [];
    for (const spread of spreads)
      for (const p of spread.pages) {
        const asset = new URL(p.images.at1600, "https://view.publitas.com").href;
        if (p.number !== pageImageUrls.length + 1 || !allowed("Carrefour", asset))
          throw Error("Pagină Carrefour invalidă");
        pageImageUrls.push(asset);
        prices.push(...carrefourPage(p.text ?? "", p.number));
      }
    if (pageImageUrls.length !== pub.numPages) throw Error("Catalog Carrefour incomplet");
    found.push(
      catalog("Carrefour", url, "structured", {
        validFrom,
        validTo,
        title: row.title,
        catalogId: String(pub.id),
        pageImageUrls,
        prices,
      }),
    );
  }
  return found;
}

const hubs: Partial<Record<Store, RegExp>> = {
  Penny: /^https:\/\/www\.penny\.ro\/oferte\/?$/,
  Kaufland: /^https:\/\/www\.kaufland\.ro\/cataloage-cu-reduceri\.html$/,
  "Mega Image": /^https:\/\/revista\.mega-image\.ro\/$/,
  Carrefour: /^https:\/\/carrefour\.ro\/(?:corporate\/)?cataloage\/?$/,
  Auchan: /^https:\/\/www\.auchan\.ro\/(?:cataloage|cataloagele-auchan(?:\/catalog-auchan)?)\/?$/,
};
export function official(store: Store, url: string, get: Load = load): CatalogFetcher | undefined {
  if (!hubs[store]?.test(url)) return;
  return {
    liveOnly: true,
    async discover(src, signal) {
      const getText = async (u: string) => (await get(store, u, signal)).bytes.toString();
      if (store === "Auchan") return discoverAuchan(getText);
      const asset = await get(store, src, signal),
        html = asset.bytes.toString();
      switch (store) {
        case "Penny":
          return penny(html, asset.url, getText);
        case "Kaufland":
          return kaufland(html, asset.url);
        case "Mega Image":
          return mega(html, asset.url);
        case "Carrefour":
          return carrefour(html, getText);
        default:
          throw Error("Sursă necunoscută");
      }
    },
  };
}
