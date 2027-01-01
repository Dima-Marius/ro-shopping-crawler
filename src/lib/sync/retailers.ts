import { profi } from "./profi";
import { today, type Store } from "../catalog";
import { allowed, load, type Load } from "./http";
import { iso, printedRange, sha, type Catalog, type CatalogFetcher } from "./manifest";
import { validWindow, type Price } from "./prices";
import { discoverAuchan } from "./auchan";
import { freshful } from "./freshful";
import { sezamo } from "./sezamo";
import { bringo, wolt } from "./delivery";
import { auchanOnline, auchanTopDeals } from "./auchan-online";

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
    found.push(
      catalog("Kaufland", url, "kaufland", {
        pdfUrl,
        catalogId: pdfUrl,
        validFrom,
        validTo,
      }),
    );
  }
  return found;
}

// Nuxt stores references as array indexes. Resolve only the required fields of
// visible product tiles, never evaluate scripts or expand the entire graph.
export function pennyPage(
  html: string,
  url: string,
  page: number,
  labels: NonNullable<Catalog["pennyProducts"]> = [],
) {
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
    if (typeof slug !== "string" || !visible.has(slug) || typeof name !== "string") continue;
    if (field(product, "published") === true && !field(product, "bundleInfo"))
      labels.push({
        name,
        size: String(field(product, "amount")) + " " + String(field(product, "volumeLabelShort")),
      });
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
  let weekly: { url: string; html: string } | undefined;
  let pages = [url],
    first = html;
  const categories = [...html.matchAll(/href="(\/categorie\/oferte-[^"?]+)"/gi)].map((m) => m[1]);
  const category = categories.find((c) => c.includes("site-kw-")) ?? categories[0];
  if (category) {
    const root = new URL(category, url).href;
    const group = await getText(root);
    weekly = { url: root, html: group };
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
  const labels: NonNullable<Catalog["pennyProducts"]> = [];
  let incomplete = 0;
  for (const [i, page] of pages.entries()) {
    let content = i ? await getText(page) : first;
    // Penny sometimes serves the shell with descriptions only. Retry the
    // advertised page, never borrow prices from another category or week.
    for (
      let retry = 0;
      retry < 3 && content.includes("data-product-slug") && !content.includes("validityStart");
      retry++
    ) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (retry + 1)));
      content = await getText(!i && pages.length > 1 && retry === 0 ? page + "?page=1" : page);
    }
    if (!content.includes("validityStart")) incomplete++;
    prices.push(...pennyPage(content, page, i + 1, labels));
  }
  // The parent weekly category has separate pagination and sometimes keeps
  // prices when the national subcategory has only product names.
  if (incomplete && weekly && labels.length) {
    const path = new URL(weekly.url).pathname;
    const numbers = [...weekly.html.matchAll(/href="([^"?]+)\?page=(\d+)"/g)]
      .filter((m) => m[1] === path)
      .map((m) => Number(m[2]));
    const count = Math.max(1, ...numbers);
    for (let n = 1; n <= Math.min(count, 20); n++) {
      const target = n === 1 ? weekly.url : weekly.url + "?page=" + n;
      try {
        const content = n === 1 ? weekly.html : await getText(target);
        if (!content.includes("validityStart")) continue;
        for (const row of pennyPage(content, target, n)) {
          if (
            labels.some((l) => l.name === row.name && l.size === row.size) &&
            !prices.some((p) => p.name === row.name && p.size === row.size)
          )
            prices.push(row);
        }
      } catch {
        break;
      }
    }
  }
  if (incomplete && labels.length) {
    try {
      const hub = await getText("https://www.penny.ro/vezi-pliantele-saptamanii");
      const cover = hub.match(
        /Catalog Național ([\d. –-]+)<\/span>[^]{0,550}?href="(https:\/\/files\.rewe\.co\.at\/PennyIntLeaflet\/RO\/[\w-]+\/)"[^>]*aria-label="Catalog Național"/i,
      );
      const dates = cover && printedRange(cover[1]);
      if (
        cover &&
        dates &&
        dates.validFrom <= today() &&
        dates.validTo >= today() &&
        prices.every((p) => p.from === dates.validFrom && p.to === dates.validTo)
      ) {
        const manifest = JSON.parse(await getText(cover[2] + "files/assets/workspace.js"));
        const pdf = manifest.downloads;
        if (
          pdf?.enabled === true &&
          /^[\p{L}\d _.-]+\.pdf$/iu.test(pdf.url) &&
          pdf.size > 0 &&
          pdf.size < 75_000_000
        ) {
          const pdfUrl = cover[2] + "files/assets/common/downloads/" + encodeURIComponent(pdf.url);
          return [
            catalog("Penny", cover[2], "structured", { prices, ...dates, pdfUrl, pennyProducts: labels }),
          ];
        }
      }
    } catch {
      /* Keep independently verified Nuxt records if the PDF is unavailable. */
    }
  }
  if (!prices.length && first.includes("data-product-slug") && !first.includes("validityStart"))
    throw Error("Penny · lista publică nu conține perioadele promoțiilor");
  if (!prices.length) throw Error("Penny · nicio ofertă națională eligibilă");
  const validFrom = prices.map((p) => p.from!).sort()[0],
    validTo = prices
      .map((p) => p.to!)
      .sort()
      .at(-1)!;
  return [
    catalog("Penny", pages[0], "structured", {
      prices,
      validFrom,
      validTo,
      ...(incomplete ? { warning: "Penny · pagini fără prețuri: " + incomplete } : {}),
    }),
  ];
}

function publication(html: string) {
  const match = html.match(/\bvar data\s*=\s*(\{"id":.+\});\s*[\r\n]/);
  if (!match) throw Error("Lipsește publicația Publitas");
  return JSON.parse(match[1]);
}
async function mega(html: string, url: string, getText: (url: string) => Promise<string>) {
  const pub = publication(html);
  const issue = (p: ReturnType<typeof publication>, source: string) => {
    const pdfUrl = p.config?.downloadPdfUrl;
    if (!pdfUrl || !allowed("Mega Image", pdfUrl)) throw Error("Mega Image · lipsește PDF-ul oficial");
    return catalog("Mega Image", source, "mega", {
      catalogId: String(p.id),
      pdfUrl,
      title: "Revista Mega Image",
    });
  };
  const found = [issue(pub, url)];
  // The hub switches covers while offers in the preceding issue can still
  // run through Sunday. Only request its PDF after checking the printed cover.
  const m = String(pub.slug).match(/^rev-nr-(\d{1,2})-(20\d\d)_e-comm$/);
  if (m && Number(m[1]) > 1) {
    const slug = "rev-nr-" + String(Number(m[1]) - 1).padStart(m[1].length, "0") + "-" + m[2] + "_e-comm";
    const previous = "https://revista.mega-image.ro/" + slug + "/";
    try {
      const prior = publication(await getText(previous));
      if (prior.slug !== slug || !pub.groupId || prior.groupId !== pub.groupId || !prior.cacheToken)
        return found;
      const spreads = JSON.parse(
        await getText(previous + "spreads.json?version=" + encodeURIComponent(prior.cacheToken)),
      );
      const cover = spreads[0]?.pages?.[0]?.text?.slice(0, 120) ?? "";
      const dates = printedRange(cover);
      if (dates && dates.validFrom <= today() && today() <= dates.validTo)
        found.push({
          ...issue(prior, previous),
          ...dates,
          title: "Revista Mega Image nr. " + (Number(m[1]) - 1),
        });
    } catch {
      // Older public issues are optional. The linked current issue remains mandatory.
    }
  }
  return found;
}

// Publitas flattens columns into a single string. A price pair must be
// contiguous with its discount AND its description. Never join across cards.
const restricted =
  /act for good|cu card|cupon|al doilea|la achizi|[0-9]\s*\+\s*[0-9]|valabil[eă]?\s+(?:doar|între)/i;
export function carrefourPage(text: string, page: number, nonfood = false): Price[] {
  const rows: Price[] = [];
  if (restricted.test(text)) return rows;
  // A page number can interrupt a price. Only remove isolated page counters,
  // never two-digit cents immediately following a LEI token.
  const body = text
    .replace(/\r/g, "")
    .trim()
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l, i, a) => !(l === String(page) && i < 3 && !/LEI|\d$/.test(a[i - 1] ?? "")))
    .join("\n");
  const pair =
    /(?:^|\n)-(\d{1,2})%\s+(\d{1,3})(?:\s*LEI\s*| )?(\d\d)(?:\s+LEI)?\s+(\d{1,3}) ?(\d\d)\s+LEI\s+/gi;
  const fixed = /(?:^|\n)(\d{1,3}) ?(\d\d)\s+LEI\s+/gi;
  const discounted = body.includes("%");
  if (!discounted && /combinație|preț per|exemplu|valabil|al 2-lea/i.test(body)) return rows;
  for (const m of body.matchAll(discounted ? pair : fixed)) {
    const after = body.slice(m.index + m[0].length);
    if (!discounted && /(?:LEI|\d{3,})$/.test(body.slice(0, m.index))) continue;
    const price = Number(discounted ? m[4] + m[5] : m[1] + m[2]) / 100;
    const regular = discounted ? Number(m[2] + m[3]) / 100 : price;
    const percent = discounted ? Number(m[1]) : 0;
    if (!price || !regular || Math.abs(100 * (1 - price / regular) - percent) > 2) continue;
    const match = nonfood
      ? after.match(
          /^([^\n%\d]+(?:\n[^\n%\d]+){0,2})\n((?:D\s*)?\d+(?:[.,]\d+)?(?:\s*[x/]\s*\d+){0,2}\s*(?:cm|mm|L|ml|W)(?:\s*\/\s*H\s*\d+\s*cm)?)(?=\n|$)/i,
        )
      : after.match(
          /^([^\n%\d]+(?:\n[^\n%\d]+){0,3}?)\s+((?:per )?(?:\d+(?:[.,]\d+)?\s*)?(?:kg|g|ml|L|buc\.?))(?=(?:,\s*(?:diverse sortimente|per pachet))?(?:\n|$))/i,
        );
    if (!match) continue;
    const label = match[1].replace(/\s+/g, " ").trim();
    if (!/^\p{Lu}/u.test(label) || /\b(?:LEI|Exemplu|Preț|gama|Disponibil|Ofertă)\b|[:,/]$/i.test(label))
      continue;
    rows.push({
      name: nonfood ? label + " " + match[2] : label,
      size: nonfood ? "1 buc" : match[2],
      ...(nonfood ? { skipRecipe: true } : {}),
      ...(!discounted ? { catalogPrice: true } : {}),
      price,
      regular,
      percent,
      page,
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
      !row.catalog_link
    )
      continue;
    const validFrom = iso(row.start_date),
      validTo = iso(row.end_date);
    if (!validWindow({ validFrom, validTo }) || validTo < today()) continue;
    const url = row.catalog_link,
      pub = publication(await getText(url));
    if (String(pub.id) !== String(row.id_publitas) || pub.numPages > 100) continue;
    const api = new URL("/" + pub.slug + "/spreads.json", url);
    api.searchParams.set("version", pub.cacheToken);
    const spreads = JSON.parse(await getText(api.href));
    const pageImageUrls: string[] = [],
      prices: Price[] = [];
    const printedPages: { page: number; text: string }[] = [];
    for (const spread of spreads)
      for (const p of spread.pages) {
        const asset = new URL(p.images.at1600, "https://view.publitas.com").href;
        if (p.number !== pageImageUrls.length + 1 || !allowed("Carrefour", asset))
          throw Error("Pagină Carrefour invalidă");
        pageImageUrls.push(asset);
        if (
          !/nonfood/i.test(row.title) &&
          p.text &&
          !/act for good|cu card|cupon|valabil[eă]?\s+(?:doar|între)/i.test(p.text) &&
          /-\d+%/.test(p.text)
        )
          printedPages.push({ page: p.number, text: p.text });
        prices.push(...carrefourPage(p.text ?? "", p.number, /nonfood/i.test(row.title)));
      }
    if (pageImageUrls.length !== pub.numPages) throw Error("Catalog Carrefour incomplet");
    found.push(
      catalog("Carrefour", url, "structured", {
        validFrom,
        validTo,
        title: row.title,
        catalogId: String(pub.id),
        pageImageUrls,
        printedPages,
        prices,
      }),
    );
  }
  return found;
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
  for (const card of section
    .split(dates[0])[0]
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .split('<div class="product-item">')
    .slice(1)) {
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
    if (name && size && pct)
      prices.push({
        name,
        size: size.trim().replace(/\/caserolă$/i, ""),
        imageUrl: card.match(/data-lazy-src="(https:\/\/froo\.ro\/app\/uploads\/[^"]+)"/)?.[1],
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
  Profi: /^https:\/\/www\.profi\.ro\/reviste-ro\/?$/,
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
      if (store === "Profi") return profi(getText);
      if (store === "Freshful") return freshful(base, getText);
      if (store === "Sezamo") return sezamo(base, getText);
      if (store === "Bringo") return bringo(base, getText);
      if (store === "Wolt") return wolt(base, getText);
      if (store === "Auchan online") return auchanOnline(base, getText);
      if (store === "Auchan") {
        const issues = await discoverAuchan(getText).catch(() => []);
        if (issues.some((c) => c.validFrom <= today() && c.validTo >= today())) return issues;
        return [...issues, ...(await auchanTopDeals(getText))];
      }
      const asset = await get(store, src, signal),
        html = asset.bytes.toString();
      switch (store) {
        case "Froo":
          return froo(html, asset.url);
        case "Penny":
          return penny(html, asset.url, getText);
        case "Kaufland":
          return kaufland(html, asset.url);
        case "Mega Image":
          return mega(html, asset.url, getText);
        case "Carrefour":
          return carrefour(html, getText);
        default:
          throw Error("Sursă necunoscută");
      }
    },
  };
}
