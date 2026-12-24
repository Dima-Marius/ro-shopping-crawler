import { it, expect, describe } from "vitest";
import { type Offer, active, discount, money, stores } from "../src/lib/catalog";
import { seedOffers } from "../src/lib/seed";
import { recipes, scaled } from "../src/lib/recipes";
import { normalize, packs, unitPrice, optimize, winners, quantity } from "../src/lib/pricing";
const day = "2026-04-04";
const data = seedOffers(day);
const offer = (store: Offer["store"], ingredient: Offer["ingredient"], price: number, size = 500): Offer => ({
  ...data[0],
  store,
  ingredient,
  size,
  price,
});
describe("unit pricing", () => {
  it("converts g, ml and larger units consistently", () => {
    expect(normalize(0.5, "kg")).toEqual({ size: 500, unit: "g" });
    expect(normalize(0.25, "L")).toEqual({ size: 250, unit: "ml" });
    expect(unitPrice(offer("Penny", "broccoli", 350, 500))).toBe(700);
    expect(unitPrice(offer("Lidl", "lapte_3_5", 200, 250))).toBe(800);
    expect(unitPrice(offer("Profi", "oua_M", 899, 10))).toBe(89.9);
    expect(quantity("lapte_3_5", 1500)).toBe("1,5 L");
    expect(money(1986.5)).toBe("19,87");
  });
  it("rounds up whole packs, rejecting zero pack sizes", () => {
    expect(packs(600, 500)).toBe(2);
    expect(packs(500, 500)).toBe(1);
    expect(packs(0, 500)).toBe(0);
    expect(() => normalize(0, "g")).toThrow();
  });
  it("ranks highlights per unit, not per sticker", () => {
    expect(winners(data).map((o) => o?.store)).toEqual(["Penny", "Mega Image", "Kaufland"]);
    expect(
      winners([offer("Penny", "piept_de_pui", 1200, 400), offer("Kaufland", "piept_de_pui", 2199, 1000)])[0]
        ?.store,
    ).toBe("Kaufland");
  });
  it("keeps discounts and active windows consistent for all seeds", () => {
    expect(data.length).toBe(175);
    for (const o of data) {
      expect(active(o, day)).toBe(true);
      expect(discount(o)).toBeGreaterThanOrEqual(18);
      expect(discount(o)).toBeLessThanOrEqual(42);
    }
  });
});
describe("optimizer", () => {
  const needs = { broccoli: 600, rosii: 500 };
  const prices = [
    offer("Penny", "broccoli", 300),
    offer("Kaufland", "broccoli", 600),
    offer("Penny", "rosii", 850),
    offer("Kaufland", "rosii", 350),
    offer("Lidl", "broccoli", 100),
  ];
  it("includes incomplete stores in the ranking but excludes them from single-store totals", () => {
    const { ranking, single, split, savings, worthTrip } = optimize(needs, prices);
    expect(ranking).toHaveLength(stores.length);
    expect(single?.shops).toEqual(["Penny"]);
    expect(single?.total).toBe(1450);
    expect(split?.shops).toEqual(["Kaufland", "Lidl"]);
    expect(split?.total).toBe(550);
    expect(savings).toBe(900);
    expect(worthTrip).toBe(true);
  });
  it("flags only savings strictly below 5 lei", () => {
    const both = prices.slice(0, 4);
    expect(optimize(needs, both).worthTrip).toBe(true);
    expect(optimize(needs, [...both, offer("Penny", "rosii", 849)]).worthTrip).toBe(false);
  });
  it("combines different sizes and enforces the two-shop limit", () => {
    const o = [offer("Penny", "rosii", 200, 400), offer("Penny", "rosii", 360, 800)];
    const { single } = optimize({ rosii: 1200 }, o);
    expect(single?.total).toBe(560);
    expect(single?.lines.length).toBe(2);
    expect(
      optimize({ rosii: 10, broccoli: 10, unt_82: 5 }, [
        ...o,
        offer("Lidl", "broccoli", 1),
        offer("Profi", "unt_82", 1),
      ]).split,
    ).toBeUndefined();
  });
  it("scales all recipes, omits pantry goods and reconciles each bill", () => {
    expect(recipes).toHaveLength(15);
    expect(scaled(recipes[0], 6, ["broccoli"])).not.toHaveProperty("broccoli");
    for (const r of recipes)
      for (const n of [1, 2, 6]) {
        const needs = scaled(r, n);
        const { split, single } = optimize(needs, data);
        expect(split!.total).toBeLessThanOrEqual(single!.total);
        for (const [id, need] of Object.entries(needs)) {
          expect(
            split!.lines
              .filter((x) => x.offer.ingredient === id)
              .reduce((sum, l) => sum + l.count * l.offer.size, 0),
          ).toBeGreaterThanOrEqual(need);
        }
      }
  });
});
