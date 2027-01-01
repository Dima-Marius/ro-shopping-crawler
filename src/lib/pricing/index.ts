import { offerUnit, ingredients, stores, type Id, type Offer, type Store, type Unit } from "../catalog";

export function normalize(quantity: number, unit: Unit | "kg" | "L") {
  const base = unit === "kg" ? "g" : unit === "L" ? "ml" : unit;
  const size = quantity * (base === unit ? 1 : 1000);
  if (!Number.isSafeInteger(size) || size <= 0) throw Error("Cantitate invalidă");
  return { size, unit: base };
}
export const priceUnit = (id: Id | Offer) =>
  ({ g: "kg", ml: "L", buc: "buc" })[typeof id === "string" ? ingredients[id].unit : offerUnit(id)];
// Keep the full ratio for ordering. Round only when formatting for display.
export const unitPrice = (o: Offer) => (o.price * (offerUnit(o) === "buc" ? 1 : 1000)) / o.size;
export function quantity(id: Id | Offer, size: number) {
  const unit = typeof id === "string" ? ingredients[id].unit : offerUnit(id);
  return size >= 1000 && unit !== "buc"
    ? String(size / 1000).replace(".", ",") + " " + priceUnit(id)
    : size + " " + unit;
}
export function packs(need: number, size: number) {
  if (size <= 0 || need < 0) throw Error("Cantități invalide");
  return Math.ceil(need / size);
}
export function winners(offers: Offer[]) {
  const map = new Map<Id, Offer>();
  for (const offer of offers) {
    if (!offer.ingredient) continue;
    const best = map.get(offer.ingredient);
    if (!best || unitPrice(offer) < unitPrice(best)) map.set(offer.ingredient, offer);
  }
  // Compare like for like within each featured category.
  return (["piept_de_pui", "iaurt_grecesc", "rosii"] as Id[]).map((id) => map.get(id));
}
export type Needs = Partial<Record<Id, number>>;
export type Line = { offer: Offer; count: number };
export type Basket = { shops: Store[]; lines: Line[]; total: number; missing: Id[] };
// Minimum cost to cover a quantity, allowing combinations of different pack sizes.
// At each reachable amount, keep only the cheapest way to reach it.
function cover(need: number, choices: Offer[]): Line[] {
  if (!choices.length || !need) return [];
  if (choices.length === 1) return [{ offer: choices[0], count: packs(need, choices[0].size) }];
  const cost = new Float64Array(need + 1).fill(Infinity);
  cost[0] = 0;
  const prev: { at: number; offer: Offer }[] = [];
  for (let at = 0; at < need; at++) {
    if (!Number.isFinite(cost[at])) continue;
    for (const offer of choices) {
      const next = Math.min(at + offer.size, need);
      if (cost[next] > cost[at] + offer.price) {
        cost[next] = cost[at] + offer.price;
        prev[next] = { at, offer };
      }
    }
  }
  const counts = new Map<Offer, number>();
  for (let i = need; i > 0; i = prev[i].at) {
    const offer = prev[i].offer;
    counts.set(offer, (counts.get(offer) ?? 0) + 1);
  }
  return Array.from(counts, ([offer, count]) => ({ offer, count }));
}
export function optimize(needs: Needs, offers: Offer[]) {
  const rows = (Object.keys(needs) as Id[])
    .filter((id) => needs[id]! > 0)
    .map((id) => ({ id, need: needs[id]!, options: offers.filter((o) => o.ingredient === id) }));
  function compute(shops: Store[]): Basket {
    const lines: Line[] = [],
      missing: Id[] = [];
    for (const { id, need, options } of rows) {
      const picks = cover(
        need,
        options.filter((o) => shops.includes(o.store)),
      );
      if (!picks.length) missing.push(id);
      lines.push(...picks);
    }
    return { shops, lines, total: lines.reduce((sum, l) => sum + l.count * l.offer.price, 0), missing };
  }
  const ranking = stores
    .map((s) => compute([s]))
    .sort((a, b) => a.missing.length - b.missing.length || a.total - b.total);
  const single = ranking.find((b) => !b.missing.length);
  let split = single;
  for (const [index, s] of stores.entries()) {
    for (const other of stores.slice(index + 1)) {
      const pair = compute([s, other]);
      if (!pair.missing.length && (!split || pair.total < split.total)) split = pair;
    }
  }
  const savings = single && split ? single.total - split.total : null;
  return { ranking, single, split, savings, worthTrip: savings !== null && savings >= 500 };
}
