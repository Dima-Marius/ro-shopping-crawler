import { expect, it } from "vitest";
import type { Offer } from "../src/lib/catalog";
import { offerTitle, searchText, weeklySelection } from "../src/lib/weekly-selection";

function offer(id: string, name: string, price: number, extra: Partial<Offer> = {}): Offer {
  return {
    id,
    name,
    price,
    regular: 1000,
    store: "Lidl",
    ingredient: null,
    unit: "buc",
    size: 1,
    brand: "",
    from: "2027-01-02",
    to: "2027-01-07",
    demo: false,
    ...extra,
  };
}

it("keeps every offer after picking a varied opening spread, without mutating the feed", () => {
  const ordinary = Array.from({ length: 35 }, (_, i) =>
    offer(String(i), "Mere", 100 + i, { imageUrl: "apples.webp" }),
  );
  const other = offer("text", "Pantofi", 50);
  const dairy = offer("dairy", "Lapte", 550, { ingredient: "lapte_3_5", unit: "ml", size: 1000 });
  const data = [other, ...ordinary, dairy];
  const result = weeklySelection(data);
  expect(result.slice(0, 2)).toEqual([ordinary[0], dairy]);
  expect(result[24]).toEqual(other);
  expect(result).toHaveLength(data.length);
  expect(new Set(result)).toEqual(new Set(data));
  expect(data[0]).toBe(other);
});

it("keeps undated and fixed prices out of the featured discounts", () => {
  const online = offer("daily", "Iaurt grecesc", 100, { observed: true, imageUrl: "yogurt.webp" });
  const fixed = offer("fixed", "Avocado", 1000, { ingredient: "avocado" });
  const weekly = offer("weekly", "Mandarine", 900, { imageUrl: "fruit.webp" });
  expect(weeklySelection([online, fixed, weekly])).toEqual([weekly, online, fixed]);
});

it("accepts Romanian searches without diacritics and avoids duplicating the brand", () => {
  const item = offer("1", "Président Telemea de vacă,", 150, { brand: "PRÉSIDENT" });
  expect(offerTitle(item)).toBe("Président Telemea de vacă");
  expect(searchText(item)).toBe("president telemea de vaca lidl");
});
