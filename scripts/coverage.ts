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
      (o.observed ? o.from === day && o.to === day : o.price < o.regular),
  );
  const result = (data: Offer[]) => {
    const found = new Set(data.map((o) => o.ingredient));
    const baskets = recipes.flatMap((r) => {
      const b = optimize(scaled(r, 2), data).split;
      return b ? [{ slug: r.slug, total: b.total, shops: b.shops }] : [];
    });
    return {
      stores: new Set(data.map((o) => o.store)).size,
      ingredients: found.size,
      missing: ids.filter((i) => !found.has(i)),
      baskets,
      prices: data.length,
    };
  };
  return { deals: result(valid.filter((o) => !o.observed)), all: result(valid) };
}
export function printCoverage(rows: Offer[], day: string) {
  const { deals, all } = coverage(rows, day);
  for (const [label, c] of [
    ["Reduceri confirmate", deals],
    ["Cu prețuri online observate azi", all],
  ] as const) {
    console.log(
      label +
        " · " +
        c.prices +
        " prețuri · " +
        c.stores +
        " surse · " +
        c.ingredients +
        "/" +
        ids.length +
        " ingrediente · " +
        c.baskets.length +
        "/" +
        recipes.length +
        " rețete complete pentru două porții.",
    );
    if (c.missing.length) console.log("Lipsesc · " + c.missing.join(", "));
    for (const b of c.baskets)
      console.log("  " + b.slug + " · " + money(b.total) + " lei · " + b.shops.join(" + "));
    if (deals.prices === all.prices) break;
  }
}
