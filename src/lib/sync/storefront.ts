import { type Id, type Store, today } from "../catalog";
import { priceUnit } from "../pricing";
import { sha, type Catalog } from "./manifest";
import { fold, identify, type Observation, type Price } from "./prices";

export type Text = (url: string) => Promise<string>;
export type Listing = Observation | (Price & { url: string; from: string; to: string });

// Limit requests per origin. A missing page fails the batch instead of silently
// replacing yesterday's complete selection with a partial one.
export async function collect<T, R>(items: T[], read: (item: T) => Promise<R[]>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += 3)
    out.push(...(await Promise.all(items.slice(i, i + 3).map(read))).flat());
  return out;
}

export function queries(html: string): { queryKey: unknown[]; state: { data: unknown } }[] {
  const raw = html.match(/<script[^>]+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  const rows = raw && JSON.parse(raw)?.props?.pageProps?.dehydratedState?.queries;
  if (!Array.isArray(rows)) throw Error("Lipsesc datele publice ale produselor");
  return rows;
}

// The same product can be promoted on several pages. Ambiguous prices or
// conflicting periods for one SKU are unsafe to publish.
export function storefront(store: Store, sourceUrl: string, rows: Listing[], day = today()): Catalog {
  const byUrl = new Map<string, Listing | null>();
  for (const p of rows) {
    const prev = byUrl.get(p.url);
    if (prev === null) continue;
    if (prev && JSON.stringify({ ...prev, page: 0 }) !== JSON.stringify({ ...p, page: 0 })) {
      byUrl.set(p.url, null);
      continue;
    }
    if (!prev || p.page < prev.page) byUrl.set(p.url, p);
  }
  const prices: Price[] = [],
    observations: Observation[] = [];
  for (const key of [...byUrl.keys()].sort()) {
    const p = byUrl.get(key);
    if (!p) continue;
    if ("regular" in p) prices.push(p);
    else observations.push(p);
  }
  return {
    store,
    sourceUrl,
    catalogId: sourceUrl,
    title: store,
    format: "online",
    contentHash: sha(JSON.stringify([store, day, prices, observations])),
    validFrom: day,
    validTo: day,
    labels: [],
    pageImageUrls: [],
    prices,
    observations,
  };
}

export const searchTerms: Record<Id, string> = {
  piept_de_pui: "piept de pui",
  pulpe_de_pui: "pulpe de pui",
  carne_tocata: "carne tocata de vita",
  iaurt_grecesc: "iaurt grecesc",
  lapte_3_5: "lapte",
  oua_M: "oua",
  branza_telemea: "telemea vaca",
  unt_82: "unt",
  rosii: "rosii ciorchine",
  castraveti: "castraveti cornichon",
  cartofi: "cartofi",
  ceapa: "ceapa",
  usturoi: "usturoi",
  broccoli: "broccoli",
  ardei: "ardei gras",
  banane: "banane",
  orez_basmati: "orez basmati",
  paste_penne: "penne rigate",
  ulei_floarea_soarelui: "ulei de floarea soarelui",
  paine_integrala: "paine integrala",
  conserva_ton: "ton in suc propriu",
  fasole_rosie: "fasole rosie",
  avocado: "avocado",
  ovaz: "fulgi de ovaz",
  smantana: "smantana",
};

export function onlineId(name: string, unit?: string) {
  const id = identify(name);
  if (!id || (unit && fold(unit) !== priceUnit(id).toLowerCase())) return;
  const s = fold(name);
  if (
    /\b(?:gaini? ouatoare|jumari|verdeata|prajiti|deshidratat\w*|vegan\w*|tartinabil\w*|conservati|muratur\w*|umplut\w*|murate|muschi\w*|copt[i]?|feliat\w* de pui|baton\w*|croissant|paste cu|ghee|pentru gatit|de baut|orez cu|cu fructe|si legume|concentrat|pesto|cereale cu)\b/.test(
      s,
    )
  )
    return;
  if (id === "ulei_floarea_soarelui" && /\b(?:ton|sardine|midii|macrou|cu|masline)\b/.test(s)) return;
  if (id === "lapte_3_5" && /\b(?:fara lactoza|lapte condensat|iaurt|cacao|bautura)\b/.test(s)) return;
  if (id === "fasole_rosie" && /\b(?:ajutor de bucatar|uscata|condiment\w*|salata)\b/.test(s)) return;
  if (id === "ovaz" && /ovaz.*\bcu (?!zipper)/.test(s)) return;
  if (id === "oua_M" && /\b(?:xl|l|s)\s*[-/]\s*m\b|\bm\s*[-/]\s*(?:xl|s|l)\b/.test(s)) return;
  return id;
}

// Reject compound amounts, ranges and approximate weights. Only one printed
// retail pack is allowed, even if a trailing amount looks like a unit price.
export function splitPack(name: string) {
  const amounts = [...name.matchAll(/\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|buc(?:ăți|ati)?)\b/gi)];
  if (
    amounts.length !== 1 ||
    /\d\s*(?:[x×+]|\-\s*\d)|\b(?:cca|aprox|minim\w*|maxim\w*|per|vrac|gratis|pachet promo|al doilea|cumpar\w*|card)\b/i.test(
      fold(name),
    )
  )
    return;
  const size = amounts[0][0];
  const label = name
    .replace(size, " ")
    .replace(/\s+/g, " ")
    .replace(/[,\s.]+$/, "")
    .trim();
  if (label) return { name: label, size };
}
