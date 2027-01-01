import { type Offer, ingredients, shift } from "../catalog";
import { normalize, priceUnit, unitPrice } from "../pricing";
import { iso, sha, type Catalog } from "./manifest";
import { allowed } from "./http";
import { normalizeItem } from "./vision";

import { onlineId, fold, decimal } from "../recipe-match";
export { identify, fold, decimal } from "../recipe-match";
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
  rateUnit?: string;
  imageUrl?: string;
  catalogPrice?: true;
  skipRecipe?: boolean;
  from?: string;
  to?: string;
};
export function checked(c: Catalog, p: Price) {
  const id = onlineId(p.name) ?? null,
    size = pack(p.size);
  const url = p.url ?? c.pageImageUrls[p.page - 1] ?? (c.pdfUrl && c.pdfUrl + "#page=" + p.page);
  const validFrom = p.from ?? c.validFrom,
    validTo = p.to ?? c.validTo;
  if (
    !/\p{L}{2}/u.test(p.name) ||
    /\b(cupon|cu card|cu aplicatia|al doilea|la achizitie|de la:|gratis|lei\/kg)\b/i.test(fold(p.name)) ||
    /^(?:pentru |de consum |amaruie |proaspata diverse|i\.g\.p\. )|\/\s*$|\d\s*\+\s*\d/.test(fold(p.name)) ||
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
    (p.catalogPrice ? p.percent !== 0 || p.price !== p.regular : p.percent < 1) ||
    p.percent >= 100
  )
    return;
  try {
    const offer = normalizeItem(
      {
        raw_name: p.name,
        brand: p.brand ?? "",
        canonical_ingredient_id: p.skipRecipe ? null : id,
        promo_price_ron: p.price,
        regular_price_ron: p.regular,
        discount_pct: p.percent,
        ...size,
        confidence_score: 1,
      },
      { ...c, validFrom, validTo },
      p.catalogPrice,
    );
    if (
      p.unitLei !== undefined &&
      (!Number.isFinite(p.unitLei) || Math.abs(unitPrice(offer.data) - 100 * p.unitLei) > 1.01)
    )
      return;
    if (p.rateUnit && priceUnit(offer.data).toLowerCase() !== p.rateUnit.toLowerCase()) return;
    if (
      p.imageUrl &&
      /^https:\/\/(?:auchan\.vteximg\.com\.br|cdn\.freshful\.ro|cdn\.sezamo\.ro|froo\.ro|storage\.googleapis\.com\/bringoimg|imageproxy\.wolt\.com)\/[\w./-]+$/i.test(
        p.imageUrl,
      )
    )
      offer.data.imageUrl = p.imageUrl;
    offer.data.id = sha(JSON.stringify([offer.data.id, validFrom, validTo]));
    offer.data.source = { url, page: p.page, catalogHash: c.contentHash };
    return offer;
  } catch {
    return;
  }
}
export type Verified = { data: Offer; confidence: number };

// Never synthesize a crossed-out price, discount or promotion period for an
// undated storefront listing. These rows only enter the optional same-day feed.
export type Observation = Pick<Price, "name" | "brand" | "size" | "price" | "page" | "unitLei"> & {
  url: string;
  markdown?: {
    skipRecipe?: boolean;
    regular: number;
    percent: number;
    imageUrl?: string;
  };
};
export function observedPrice(c: Catalog, p: Observation, day: string): Offer | undefined {
  if (p.markdown) {
    const offer = checked({ ...c, validFrom: day, validTo: day }, { ...p, ...p.markdown })?.data;
    if (offer)
      return {
        ...offer,
        observed: true,
        id: sha(JSON.stringify([c.store, p.url, day, offer.price, offer.regular, offer.size])),
      };
    return;
  }
  const ingredient = onlineId(p.name),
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
