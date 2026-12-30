import { type Id, type Offer, ingredients, shift } from "../catalog";
import { normalize, unitPrice } from "../pricing";
import { iso, sha, type Catalog } from "./manifest";
import { allowed } from "./http";
import { normalizeItem } from "./vision";

export const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const decimal = (s: string) => Number(s.replace(",", "."));

// Only map named variants. A deal for red onions, for example, cannot price yellow onions.
const rules: [Id, RegExp][] = [
  ["piept_de_pui", /\bpiept (?:de )?pui\b/],
  ["pulpe_de_pui", /\bpulpe (?:superioare |inferioare |intregi )?(?:de )?pui\b/],
  ["carne_tocata", /\bcarne tocata (?:de )?vita\b/],
  ["iaurt_grecesc", /\biaurt (?:cu specific |(?:in )?stil )?grecesc\b.*\b10\s*%/],
  ["lapte_3_5", /\blapte\b.*\b3[,.]5\s*%/],
  ["oua_M", /\boua\b.*\bm\b/],
  ["branza_telemea", /\btelemea (?:maturata )?(?:din lapte |de )?(?:de )?vaca\b/],
  ["unt_82", /\bunt\b.*\b82\s*%/],
  ["rosii", /\brosii (?:(?:cherry|cocktail|strabena) )?(?:pe |cu |la )?ciorchine\b/],
  ["castraveti", /\bcastraveti cornichon\b/],
  ["cartofi", /\bcartofi albi\b/],
  ["ceapa", /\bceapa galbena\b/],
  ["usturoi", /^(?:eco )?usturoi(?: proaspat| solo| vrac| romania| curatat ambalat)?$/],
  ["broccoli", /^(?:eco )?broc{1,2}oli(?: proaspat)?(?: \d+\s*g)?$/],
  ["ardei", /\bardei gras\b/],
  ["banane", /^(?:bio )?banane(?: bio)?$/],
  ["orez_basmati", /\borez basmati\b/],
  ["paste_penne", /\bpenne rigate\b/],
  ["ulei_floarea_soarelui", /\bulei (?:rafinat )?(?:de |din )?floarea[ -]soarelui\b/],
  ["paine_integrala", /\bpaine (?:eco )?(?:integrala|din grau integral)\b/],
  ["conserva_ton", /\bton\b.*\bin suc propriu\b/],
  ["fasole_rosie", /\bfasole rosie\b/],
  ["avocado", /\bavocado hass\b/],
  ["ovaz", /\bfulgi (?:fini )?de ovaz\b/],
  ["smantana", /\bsmantana\b.*\b20\s*%/],
];
export function identify(name: string) {
  const s = fold(name);
  if (
    /\b(?:kefir|chefir|sana|capra|oaie|miel|chiftele|gratar|salam|granola|salbatic|cu ciocolata|cu busuioc|cu piper|lupini|cu ierburi|dulci.acrisori|saramura de castraveti)\b/.test(
      s,
    )
  )
    return;
  if (s.includes("fulgi") && /\b(?:paine|faina|musli|cu banane|cu mere)\b/.test(s)) return;
  if (/\bcastraveti\b/.test(s) && /\b(?:saramura|borcan|muratur\w*|acrit\w*)\b/.test(s)) return;
  if (
    /\b(?:sunca|salam|pastrama|crenvursti|parizer|rulada|sandvis|sandwich|carnati|crocant\w*|burger\w*|pateu?|nuggets|preparat|amestec|piure|mix|pulbere|pudra|fulgi de cartofi|fasole rosie uscata|lapte condensat|tocata din piept|cu piept|cu ardei|cu fasole|cu fulgi|cu orez|cu ceapa|cu iaurt|cu ulei|cu carne|in ulei|m\s*[-/]\s*l|s\s*[-/]\s*m)\b/.test(
      s,
    )
  )
    return;
  if (
    /\b(?:porc|amestec|marinat\w*|afumat\w*|pane|snitel|aroma|sos|supa|crema|murati|otet|congelat\w*|chips\w*|desert|biscuiti|prajitur\w*|cu unt|cu smantana|cu lapte|cu telemea|lapte batut|lapte praf)\b/.test(
      s,
    )
  )
    return;
  const matches = rules.filter(([, rule]) => rule.test(s));
  if (matches.length === 1) return matches[0][0];
}
export function pack(text: string) {
  const s = fold(text)
    .replace(/^(?:per|sac|plasa|caserola|punga|cutie)\s+/, "")
    .replace(/\.$/, "");
  const m = s.match(/^(\d+(?:[.,]\d+)?)?\s*(kg|g|ml|l|buc(?:ati)?)$/);
  if (!m || (!m[1] && !/^(?:per |\/)/i.test(text))) return;
  const unit = m[2] === "l" ? "L" : m[2].startsWith("buc") ? "buc" : (m[2] as "kg" | "g" | "ml");
  return { pack_quantity: decimal(m[1] ?? "1"), pack_unit: unit } as const;
}
export function validWindow(c: Pick<Catalog, "validFrom" | "validTo">) {
  return (
    !!iso(c.validFrom) && !!iso(c.validTo) && c.validFrom <= c.validTo && c.validTo <= shift(c.validFrom, 45)
  );
}
export type Price = {
  name: string;
  brand?: string;
  size: string;
  price: number;
  regular: number;
  percent: number;
  page: number;
  url?: string;
  unitLei?: number;
  from?: string;
  to?: string;
};
export function checked(c: Catalog, p: Price) {
  const id = identify(p.name),
    size = pack(p.size);
  const url = p.url ?? c.pageImageUrls[p.page - 1] ?? (c.pdfUrl && c.pdfUrl + "#page=" + p.page);
  const validFrom = p.from ?? c.validFrom,
    validTo = p.to ?? c.validTo;
  if (
    !id ||
    !size ||
    !url ||
    !allowed(c.store, url) ||
    !Number.isInteger(p.page) ||
    p.page < 1 ||
    !validWindow(c) ||
    !validWindow({ validFrom, validTo }) ||
    validFrom < c.validFrom ||
    validTo > c.validTo ||
    ![p.price, p.regular, p.percent].every(Number.isFinite) ||
    p.percent < 1 ||
    p.percent >= 100
  )
    return;
  try {
    const offer = normalizeItem(
      {
        raw_name: p.name,
        brand: p.brand ?? "",
        canonical_ingredient_id: id,
        promo_price_ron: p.price,
        regular_price_ron: p.regular,
        discount_pct: p.percent,
        ...size,
        confidence_score: 1,
      },
      { ...c, validFrom, validTo },
    );
    if (
      p.unitLei !== undefined &&
      (!Number.isFinite(p.unitLei) || Math.abs(unitPrice(offer.data) - 100 * p.unitLei) > 1.01)
    )
      return;
    offer.data.id = sha(JSON.stringify([offer.data.id, validFrom, validTo]));
    offer.data.source = { url, page: p.page, catalogHash: c.contentHash };
    return offer;
  } catch {
    return;
  }
}
export type Verified = { data: Offer; confidence: number };

// Never synthesize a crossed-out price, discount or promotion period for an
// undated storefront listing. These rows only enter the optional recipe input.
export type Observation = Pick<Price, "name" | "brand" | "size" | "price" | "page" | "unitLei"> & {
  url: string;
};
export function observedPrice(c: Catalog, p: Observation, day: string): Offer | undefined {
  const ingredient = identify(p.name),
    parsed = pack(p.size);
  if (!ingredient || !parsed || !allowed(c.store, p.url) || !Number.isInteger(p.page) || p.page < 1) return;
  const price = Math.round(p.price * 100);
  if (!Number.isSafeInteger(price) || price < 1 || price > 100000 || Math.abs(price - p.price * 100) > 1e-6)
    return;
  let amount;
  try {
    amount = normalize(parsed.pack_quantity, parsed.pack_unit);
  } catch {
    return;
  }
  if (amount.size > 50000 || amount.unit !== ingredients[ingredient].unit) return;
  const data: Offer = {
    id: sha(JSON.stringify([c.store, p.url, day, price, amount.size])),
    name: p.name.slice(0, 120),
    brand: p.brand?.slice(0, 70) ?? "",
    ingredient,
    size: amount.size,
    price,
    regular: price,
    demo: false,
    observed: true,
    store: c.store,
    from: day,
    to: day,
    source: { url: p.url, page: p.page, catalogHash: c.contentHash },
  };
  if (
    p.unitLei !== undefined &&
    (!Number.isFinite(p.unitLei) || Math.abs(unitPrice(data) - 100 * p.unitLei) > 1.01)
  )
    return;
  return data;
}
