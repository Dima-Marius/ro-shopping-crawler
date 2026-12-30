import { today, type Store } from "../catalog";
import { allowed, load, type Load } from "./http";
import { official, profiHighlights } from "./retailers";
import { type Catalog, type CatalogFetcher, iso, sha } from "./manifest";
export { type Catalog, type CatalogFetcher, iso, sha } from "./manifest";
type Obj = Record<string, unknown>;
const object = (o: unknown): o is Obj => !!o && typeof o === "object" && !Array.isArray(o);
function* walk(node: unknown, depth = 0): Generator<Obj> {
  if (depth > 12) return;
  if (object(node)) yield node;
  if (object(node) || Array.isArray(node)) for (const v of Object.values(node)) yield* walk(v, depth + 1);
}
function links(store: Store, base: string) {
  return (v: unknown) => {
    if (typeof v !== "string" || !v) return "";
    try {
      const u = new URL(v.replaceAll("&amp;", "&"), base);
      u.hash = "";
      return allowed(store, u.href) ? u.href : "";
    } catch {
      return "";
    }
  };
}
function parseManifest(store: Store, url: string, m: Obj, parent: Obj = {}): Catalog | undefined {
  const link = links(store, url);
  const pages = m.pages ?? m.pageImageUrls;
  const pageImageUrls: string[] = [],
    labels: string[] = [];
  if (Array.isArray(pages)) {
    for (const p of pages) {
      const image = object(p) ? (p.zoom ?? p.imageUrl ?? p.image ?? p.url) : p;
      const asset = link(object(image) ? image.url : image);
      if (asset) {
        pageImageUrls.push(asset);
        labels.push(String(object(p) ? (p.category ?? p.title ?? "") : ""));
      }
    }
  }
  const pdfUrl = link(m.hiResPdfUrl ?? m.pdfUrl ?? m.pdf) || undefined;
  if (!pdfUrl && !pageImageUrls.length) return;
  const validFrom = iso(m.offerStartDate ?? m.validFrom ?? parent.offerStartDate ?? m.startDate);
  const validTo = iso(m.offerEndDate ?? m.validTo ?? parent.offerEndDate ?? m.endDate);
  const catalogId = String(m.flyerIdentifier ?? m.slug ?? m.id ?? parent.slug ?? pdfUrl ?? pageImageUrls[0]);
  const title = String(m.title ?? m.name ?? parent.title ?? "Catalog " + store).slice(0, 160);
  const contentHash = sha(
    JSON.stringify([validFrom, validTo, pageImageUrls.length ? pageImageUrls : pdfUrl]),
  );
  return {
    store,
    catalogId,
    title,
    validFrom,
    validTo,
    sourceUrl: url,
    contentHash,
    pageImageUrls,
    pdfUrl,
    labels,
  };
}
export class LidlFetcher implements CatalogFetcher {
  readonly liveOnly = true;
  constructor(private get: Load = load) {}
  async discover(url: string, signal: AbortSignal) {
    const overview = JSON.parse((await this.get("Lidl", url, signal)).bytes.toString());
    const active = new Map<string, Obj>();
    for (const row of walk(overview)) {
      // The public v4 overview provides flyerJson instead of a top-level slug.
      // "current" describes publication, even for next week's prices.
      const detail = links("Lidl", url)(row.flyerJson);
      if (row.flyerJson && !detail) continue;
      if (detail && !/s[ăa]pt[ăa]m[âa]nal/i.test(String(row.name))) continue;
      if (
        Array.isArray(row.regions) &&
        row.regions.length &&
        !row.regions.some((r) => object(r) && r.type === "national")
      )
        continue;
      if (row.isActive === false || (row.offerEndDate && iso(row.offerEndDate) < today())) continue;
      const slug =
        (detail && new URL(detail).searchParams.get("flyer_identifier")) ||
        (row.slug ?? row.flyerIdentifier ?? row.flyer_identifier ?? row.identifier ?? row.flyerSlug);
      if (
        typeof slug === "string" &&
        ["current", "upcoming", "future", "next"].includes(String(row.status).toLowerCase())
      )
        active.set(slug, row);
    }
    const results = await Promise.allSettled(
      [...active].slice(0, 10).map(async ([slug, parent]) => {
        const target = new URL("/v4/flyer", url);
        target.search = new URLSearchParams({
          flyer_identifier: slug,
          region_id: "0",
          region_code: "0",
        }).toString();
        const detail = links("Lidl", url)(parent.flyerJson) || target.href;
        const json = JSON.parse((await this.get("Lidl", detail, signal)).bytes.toString());
        const node = json.flyer ?? json;
        const c = parseManifest("Lidl", detail, node, parent);
        if (!c || (node.id && parent.id && node.id !== parent.id)) throw Error("Catalog invalid · " + slug);
        c.catalogId = slug;
        if (c.pdfUrl) {
          c.format = "lidl";
          c.contentHash = sha(JSON.stringify([c.contentHash, c.pdfUrl, node.fileSize]));
        }
        return c;
      }),
    );
    const catalogs = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    for (const [i, r] of results.entries()) {
      if (
        r.status === "rejected" &&
        (!catalogs.length || iso([...active.values()][i].offerStartDate) <= today())
      )
        throw r.reason;
    }
    return catalogs;
  }
}
// Read embedded JSON, direct assets and one level of same-registry flipbook manifests.
export class RetailerHubAutoDiscovery implements CatalogFetcher {
  get liveOnly() {
    return this.store === "Profi";
  }
  constructor(
    private store: Store,
    private get: Load = load,
  ) {}
  async discover(url: string, signal: AbortSignal) {
    const { store, get } = this;
    const found = new Map<string, Catalog>();
    const push = (c?: Catalog) => {
      if (c) found.set(c.contentHash, c);
    };
    async function inspect(src: string, nested = false) {
      const asset = await get(store, src, signal, 40_000_000);
      const base = asset.url;
      if (asset.bytes.subarray(0, 5).toString() === "%PDF-") {
        const c = parseManifest(store, base, { pdfUrl: base })!;
        push({ ...c, pdf: asset.bytes, contentHash: sha(asset.bytes) });
        return;
      }
      const text = asset.bytes.toString();
      if (store === "Profi" && !nested && /\/reviste-ro\/?$/.test(base)) {
        const magazine = links(
          store,
          base,
        )(text.match(/href=["']([^"']*\/revista\/revista-profi[^"']*)["']/i)?.[1]);
        if (magazine) {
          await inspect(magazine, true);
          return;
        }
      }
      if (store === "Profi" && /player\.flipsnack\.com/i.test(text) && !/\.pdf\b/i.test(text))
        throw Error("Profi · vizualizator Flipsnack fără PDF public identificat");
      const json = (raw: string) => {
        let doc;
        try {
          doc = JSON.parse(raw);
        } catch {
          return;
        }
        for (const node of walk(doc)) push(parseManifest(store, base, node));
      };
      json(text);
      for (const m of text.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)) json(m[1].trim());
      const clean = text.replaceAll("\\/", "/").replaceAll("\\u002F", "/").replaceAll("\\u0026", "&");
      const link = links(store, base);
      const pages = new Set<string>(),
        embeds = new Set<string>();
      for (const m of clean.matchAll(
        /["']([^"'<>\s]{1,2048}\.(?:pdf|jpe?g|webp|json)(?:\?[^"'<>\s]*)?)["']/gi,
      )) {
        const target = link(m[1]);
        if (!target) continue;
        const path = new URL(target).pathname;
        if (
          /\.pdf$/i.test(path) &&
          !/accessibility|accesibilitate|regulament|politica|termeni|concurs|retragere/i.test(path)
        ) {
          if (![...found.values()].some((c) => c.pdfUrl === target))
            push(parseManifest(store, base, { pdfUrl: target, title: path.split("/").pop() }));
        } else if (/\.json$/i.test(path) && /manifest|catalog|flipbook|revista|flyer/i.test(path))
          embeds.add(target);
        else if (/(?:page|pagina|pages\/|zoom\/|large\/|catalog\/)[-_]?\d+\.(jpe?g|webp)$/i.test(path))
          pages.add(target);
      }
      if (pages.size > 1 && ![...found.values()].some((c) => c.pageImageUrls.length))
        push(
          parseManifest(store, base, {
            pages: [...pages].sort((a, b) => a.localeCompare(b, "en", { numeric: true })),
          }),
        );
      for (const m of clean.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)) {
        const target = link(m[1]);
        if (target) embeds.add(target);
      }
      if (!nested) await Promise.allSettled([...embeds].slice(0, 3).map((u) => inspect(u, true)));
    }
    if (store !== "Profi" || !/^https:\/\/www\.profi\.ro\/reviste-ro\/?$/.test(url)) {
      await inspect(url);
      return [...found.values()];
    }

    let magazineError: unknown;
    try {
      await inspect(url);
    } catch (error) {
      if (signal.aborted) throw error;
      magazineError = error;
    }
    if (found.size) return [...found.values()];
    const home = "https://www.profi.ro/";
    const asset = await get(store, home, signal);
    const highlights = asset.url === home && profiHighlights(asset.bytes.toString(), home);
    if (highlights) return [highlights];
    if (magazineError) throw magazineError;
    return [];
  }
}
export function fetcher(store: Store, url: string) {
  return store === "Lidl" && new URL(url).pathname.endsWith("/overview")
    ? new LidlFetcher()
    : (official(store, url) ?? new RetailerHubAutoDiscovery(store));
}
