import { shift, today, type Store } from "../catalog";
import { allowed, load, type Load } from "./http";
import { iso, printedRange, sha, type Catalog, type CatalogFetcher } from "./manifest";
import { decimal, fold, identify, validWindow, type Price } from "./prices";
import { discoverAuchan } from "./auchan";
import { freshful } from "./freshful";
import { sezamo } from "./sezamo";
import { bringo, wolt } from "./delivery";
import { auchanOnline } from "./auchan-online";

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
const megaHub = "https://revista.mega-image.ro/";
const megaPublisher = "https://view.publitas.com/mega-image/";

async function mega(get: Load, signal: AbortSignal) {
  // Both entry points publish the same magazine. Some networks can reach
  // the public Publitas group but receive HTTP 403 on the custom domain.
  let root = megaHub;
  const asset = await get("Mega Image", root, signal).catch((error) => {
    if (signal.aborted || !(error instanceof Error && /^HTTP 403\b/.test(error.message))) throw error;
    root = megaPublisher;
    return get("Mega Image", root, signal);
  });
  const pub = publication(asset.bytes.toString());
  const getText = async (url: string) => (await get("Mega Image", url, signal)).bytes.toString();
  const issue = (p: ReturnType<typeof publication>, source: string) => {
    const pdfUrl = p.config?.downloadPdfUrl;
    if (!pdfUrl || !allowed("Mega Image", pdfUrl)) throw Error("Mega Image · lipsește PDF-ul oficial");
    if (root === megaPublisher) {
      // The publisher hosts many unrelated retailers. Require this group's
      // weekly edition and the exact group/issue pair on the PDF asset.
      const pdf = new URL(pdfUrl);
      if (
        p.groupId !== 33459 ||
        !Number.isSafeInteger(p.id) ||
        !/^rev-nr-\d{1,2}-20\d\d_e-comm$/.test(p.slug) ||
        pdf.origin !== "https://view.publitas.com" ||
        !pdf.pathname.startsWith("/33459/" + p.id + "/pdfs/")
      )
        throw Error("Mega Image · identitatea publicației nu corespunde");
    }
    // Preserve the existing hash across both domains, including when a
    // previously processed issue becomes the overlapping previous edition.
    const canonical = source.replace(megaPublisher, megaHub);
    const result = catalog("Mega Image", canonical, "mega", {
      catalogId: String(p.id),
      pdfUrl,
      title: "Revista Mega Image",
    });
    return { ...result, sourceUrl: source };
  };
  const found = [issue(pub, asset.url)];
  // The hub switches covers while offers in the preceding issue can still
  // run through Sunday. Only request its PDF after checking the printed cover.
  const m = String(pub.slug).match(/^rev-nr-(\d{1,2})-(20\d\d)_e-comm$/);
  if (!m || !pub.groupId) return found;
  const number = Number(m[1]);
  // The holiday edition can span two weeks. At the January reset, check
  // only the final weekly numbers and verify the actual printed period.
  const year = number === 1 ? Number(m[2]) - 1 : Number(m[2]);
  const candidates = number === 1 ? [53, 52, 51] : [number - 1];
  for (const n of candidates) {
    const slug = "rev-nr-" + String(n).padStart(m[1].length, "0") + "-" + year + "_e-comm";
    const previous = root + slug + "/";
    try {
      const prior = publication(await getText(previous));
      if (prior.slug !== slug || prior.groupId !== pub.groupId || !prior.cacheToken) continue;
      const spreads = JSON.parse(
        await getText(previous + "spreads.json?version=" + encodeURIComponent(prior.cacheToken)),
      );
      const cover = spreads[0]?.pages?.[0]?.text?.slice(0, 120) ?? "";
      const dates = printedRange(cover);
      if (dates && dates.validFrom <= today() && today() <= dates.validTo)
        found.push({
          ...issue(prior, previous),
          ...dates,
          title: "Revista Mega Image nr. " + n,
        });
      if (dates) break;
    } catch {
      // Older public issues are optional. Do not lose a valid current edition on timeout.
      if (signal.aborted) break;
    }
  }
  return found;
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
    // Holiday Hyper issues can be named after the featured food category.
    const title = fold(row.title ?? "");
    if (
      row.status !== 1 ||
      row.store_type_id !== 1 ||
      !row.regions?.includes("bucuresti") ||
      !/\bfood\b|alimentar|saptaman|hipermarket|\bhyper\b.*\b(?:peste|carne|lactate|legume|fructe)\b/.test(title) ||
      /non.?food|jucarii|decoratiuni|electrocasnice|textile/.test(title)
    )
      continue;
    const validFrom = iso(row.start_date),
      validTo = iso(row.end_date);
    if (!validWindow({ validFrom, validTo }) || validTo < today() || found.length >= 3) continue;
    const url = row.catalog_link,
      pub = publication(await getText(url));
    if (
      !row.id_publitas ||
      String(pub.id) !== String(row.id_publitas) ||
      !Number.isInteger(pub.numPages) ||
      pub.numPages < 1 ||
      pub.numPages > 100
    )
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

// The magazine viewer may expose no downloadable catalog. Profi also
// prints complete, individually dated price labels on its own homepage.
export function profiHighlights(html: string, url: string) {
  const text = html
    .replace(/<!--[\s\S]*?-->|<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>|&nbsp;|&#160;/gi, " ")
    .replace(/&ndash;|&#8211;/gi, "-")
    .replace(/\s+/g, " ");
  // Each slide omits the year. Resolve it only inside the explicit weekly
  // window on this same page, including offers spanning New Year.
  const ranges = new Set(
    [...text.matchAll(/Oferte speciale valabile în perioada (\d\d\.\d\d\s*[-–]\s*\d\d\.\d\d\.\d{4})/gi)]
      .map((m) => m[1]),
  );
  if (ranges.size !== 1) return;
  const window = printedRange([...ranges][0]);
  if (!window || window.validFrom > today() || window.validTo < today()) return;
  const dates = new Map<string, string>();
  const month = new Intl.DateTimeFormat("ro-RO", { month: "long", timeZone: "UTC" });
  for (let d = window.validFrom; d <= window.validTo; d = shift(d, 1))
    dates.set(Number(d.slice(-2)) + " " + month.format(new Date(d)), d);

  const prices: Price[] = [];
  for (const card of text.split(/Promoție valabilă în perioada /i).slice(1)) {
    const m = card.match(
      /^(\d{1,2})(?: ([a-z]+))? [-–] (\d{1,2}) ([a-z]+)\. În limita stocului disponibil\. (.{2,100}?) (\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|buc)|\/kg) (\d{1,3},\d\d)\s*\*{1,2} (\d{1,3}) (\d\d) lei -(\d{1,2})\s*%\s*$/i,
    );
    if (!m || !identify(m[5]) || /card|app|cupon|cumpăr|al doilea|[+*%]/i.test(m[5])) continue;
    const from = dates.get(Number(m[1]) + " " + (m[2] ?? m[4]).toLowerCase());
    const to = dates.get(Number(m[3]) + " " + m[4].toLowerCase());
    if (!from || !to || from > to) continue;
    prices.push({
      name: m[5],
      size: m[6].toLowerCase() === "/kg" ? "per kg" : m[6],
      regular: decimal(m[7]),
      price: Number(m[8] + m[9]) / 100,
      percent: Number(m[10]),
      from,
      to,
      page: 1,
      url,
    });
  }
  if (prices.length)
    return catalog("Profi", url, "structured", { ...window, prices, title: "Profi · promoții pe prima pagină" });
}

export function froo(html: string, url: string) {
  const section = html.split('data-term-slug="frooferta">')[1];
  const dates = section?.match(
    /Promoția este valabilă în perioada (\d{1,2}\.\d\d\.20\d\d) (?:&#8211;|–|-) (\d{1,2}\.\d\d\.20\d\d)/g,
  );
  if (dates?.length !== 1) throw Error("Froo · perioadă neconfirmată");
  const window = printedRange(dates[0].replace("&#8211;", "–").replace(/\b(\d)\./g, "0$1."));
  if (!window) throw Error("Froo · perioadă invalidă");
  const prices: Price[] = [];
  for (const card of section.split(dates[0])[0].split('<div class="product-item">').slice(1)) {
    if (
      !card.includes("product-price--has-promotion-price") ||
      /product-price__from|has-app-price|de la:|cupon|card|al doilea|\d\s*\+\s*\d/i.test(card)
    )
      continue;
    const name = card.match(/class="product-item-content__title">([^<>]+)<\/h3>/)?.[1];
    const size = card.match(/product-item-content__informations">([^<>]+)<\/p>/)?.[1];
    const pct = card.match(/class="product-price__discount">-(\d+)%</)?.[1];
    const pair = (prefix: string) => {
      const whole = card.match(new RegExp(prefix + 'main">\\s*(\\d+)<'))?.[1];
      const cents = card.match(new RegExp(prefix + 'decimal">\\s*(\\d\\d)\\s*<'))?.[1];
      return Number(whole + "." + cents);
    };
    if (name && size && pct && identify(name))
      prices.push({
        name,
        size,
        percent: Number(pct),
        page: 1,
        url,
        price: pair("product-price__text--"),
        regular: pair("product-price__base-"),
      });
  }
  if (!prices.length) throw Error("Froo · nicio reducere eligibilă la preț fix");
  return [catalog("Froo", url, "structured", { ...window, prices })];
}

const hubs: Partial<Record<Store, RegExp>> = {
  Freshful: /^https:\/\/www\.freshful\.ro\/oferte\/?$/,
  Sezamo: /^https:\/\/www\.sezamo\.ro\/cautare\/?$/,
  Bringo: /^https:\/\/www\.bringo\.ro\/ro\/search\/carrefour_orhideea\/?$/,
  Wolt: /^https:\/\/wolt\.com\/ro\/rou\/bucharest\/venue\/profi-bd-timisoara-101-bucuresti-3717\/?$/,
  Froo: /^https:\/\/froo\.ro\/frooferta\/?$/,
  "Auchan online": /^https:\/\/www\.auchan\.ro\/fructe-si-legume\/legume-proaspete\/c\/?$/,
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
      const base = src.replace(/\/$/, "");
      if (store === "Freshful") return freshful(base, getText);
      if (store === "Sezamo") return sezamo(base, getText);
      if (store === "Bringo") return bringo(base, getText);
      if (store === "Wolt") return wolt(base, getText);
      if (store === "Auchan online") return auchanOnline(base, getText);
      if (store === "Auchan") return discoverAuchan(getText);
      if (store === "Mega Image") return mega(get, signal);
      const asset = await get(store, src, signal),
        html = asset.bytes.toString();
      switch (store) {
        case "Froo":
          return froo(html, asset.url);
        case "Penny":
          return penny(html, asset.url, getText);
        case "Kaufland":
          return kaufland(html, asset.url);
        case "Carrefour":
          return carrefour(html, getText);
        default:
          throw Error("Sursă necunoscută");
      }
    },
  };
}
