import { categoryOf, discount, ingredients, type Offer } from "./catalog";

export const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function offerTitle(o: Offer) {
  const name = o.name.trim().replace(/,$/, "");
  return o.brand && !fold(name).startsWith(fold(o.brand)) ? o.brand + " " + name : name;
}

export function searchText(o: Offer) {
  return fold([offerTitle(o), o.store, o.ingredient ? ingredients[o.ingredient].name : ""].join(" ").trim());
}

// Only the opening spread is curated. Keep every listing, even without a photo or recipe match.
export function weeklySelection(offers: Offer[]) {
  const sorted = offers
    .map((offer) => ({
      offer,
      category: categoryOf(offer),
      saving: discount(offer),
      name: fold(offer.name),
    }))
    .sort((a, b) => b.saving - a.saving);
  const picks = new Set<Offer>();
  const illustrated = sorted.filter(
    ({ offer, saving, category }) =>
      !offer.observed &&
      saving > 0 &&
      (offer.imageUrl || offer.ingredient) &&
      category !== "Casă & îngrijire" &&
      category !== "Altele",
  );
  // A breakfast theme when those products are on special, with pack counts for eggs.
  const breakfast = [
    illustrated.find(({ name, category }) => category === "Legume & Fructe" && /\bavocado\b/.test(name)),
    illustrated.find(({ name, category }) => category === "Lactate" && /\biaurt\b/.test(name)),
    illustrated.find(({ name, category }) => category === "Legume & Fructe" && /\brosii cherry\b/.test(name)),
    illustrated.find(({ name, offer }) => /^oua\b/.test(name) && offer.size > 1),
  ];
  for (const pick of breakfast) if (pick) picks.add(pick.offer);
  // Give different aisles a turn before repeating any one section.
  const aisles = new Map<string, Offer[]>();
  for (const { offer, category } of illustrated) {
    if (picks.has(offer)) continue;
    if (!aisles.has(category)) aisles.set(category, []);
    aisles.get(category)!.push(offer);
  }
  for (let i = 0; picks.size < 24; i++) {
    const previous = picks.size;
    for (const aisle of aisles.values()) {
      if (aisle[i]) picks.add(aisle[i]);
      if (picks.size === 24) break;
    }
    if (previous === picks.size) break;
  }
  return [...picks, ...sorted.filter(({ offer }) => !picks.has(offer)).map(({ offer }) => offer)];
}
