import { active, ids, money, type Offer } from "../src/lib/catalog";
import { optimize } from "../src/lib/pricing";
import { recipes, scaled } from "../src/lib/recipes";

export function coverage(rows: Offer[], day: string) {
  const valid = rows.filter(
    (o) =>
      !o.demo &&
      active(o, day) &&
      o.source?.url &&
      o.source.catalogHash &&
      Number.isInteger(o.source.page) &&
      o.source.page > 0 &&
      o.price > 0 &&
      (o.observed ? o.from === day && o.to === day : o.price <= o.regular),
  );
  const result = (data: Offer[]) => {
    const found = new Set(data.flatMap((o) => (o.ingredient ? [o.ingredient] : [])));
    const baskets = recipes.flatMap((r) => {
      const b = optimize(scaled(r, 2), data).split;
      return b ? [{ slug: r.slug, total: b.total, shops: b.shops }] : [];
    });
    return {
      stores: new Set(data.map((o) => o.store)).size,
      ingredients: found.size,
      observedDeals: data.filter((o) => o.observed && o.price < o.regular).length,
      unmatched: data.filter((o) => !o.ingredient).length,
      missing: ids.filter((i) => !found.has(i)),
      baskets,
      prices: data.length,
    };
  };
  return {
    deals: result(valid.filter((o) => !o.observed)),
    all: result(valid),
  };
}
export function printCoverage(rows: Offer[], day: string) {
  const { deals, all } = coverage(rows, day);
  for (const [label, c] of [
    ["Oferte cu perioadă confirmată", deals],
    ["Cu prețuri online observate azi", all],
  ] as const) {
    console.log(
      label +
        " · " +
        c.prices +
        " prețuri · " +
        c.stores +
        " surse · " +
        c.unmatched +
        " produse fără asociere la rețete · " +
        c.ingredients +
        "/" +
        ids.length +
        " ingrediente · " +
        c.baskets.length +
        "/" +
        recipes.length +
        " rețete complete pentru două porții.",
    );
    if (c.observedDeals)
      console.log(
        c.observedDeals,
        "reduceri observate azi fără perioadă confirmată, incluse numai în prețurile online.",
      );
    if (c.missing.length) console.log("Lipsesc · " + c.missing.join(", "));
    for (const b of c.baskets)
      console.log("  " + b.slug + " · " + money(b.total) + " lei · " + b.shops.join(" + "));
    if (deals.prices === all.prices) break;
  }
}
