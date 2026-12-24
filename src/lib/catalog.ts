export const demoStores = [
  "Penny",
  "Kaufland",
  "Profi",
  "Mega Image",
  "Lidl",
  "Carrefour",
  "Auchan",
] as const;
export const onlineStores = ["Freshful", "Sezamo", "Bringo", "Wolt", "Auchan online"] as const;
export const stores = [...demoStores, ...onlineStores, "Froo"] as const;
export type Store = (typeof stores)[number];
export const locations: Partial<Record<Store, string>> = {
  Bringo: "Carrefour Orhideea",
  Wolt: "Profi Bd. Timișoara 101",
};
export const categories = ["Toate", "Carne", "Lactate", "Legume & Fructe", "Cămară", "Brutărie"] as const;
export type Unit = "g" | "ml" | "buc";
export type CanonicalIngredient = {
  name: string;
  category: Exclude<(typeof categories)[number], "Toate">;
  unit: Unit;
  image: number;
};
export const ingredients = {
  piept_de_pui: { name: "Piept de pui", category: "Carne", unit: "g", image: 0 },
  pulpe_de_pui: { name: "Pulpe de pui", category: "Carne", unit: "g", image: 1 },
  carne_tocata: { name: "Carne tocată de vită", category: "Carne", unit: "g", image: 2 },
  iaurt_grecesc: { name: "Iaurt grecesc 10%", category: "Lactate", unit: "g", image: 3 },
  lapte_3_5: { name: "Lapte 3,5% grăsime", category: "Lactate", unit: "ml", image: 4 },
  oua_M: { name: "Ouă proaspete M", category: "Lactate", unit: "buc", image: 5 },
  branza_telemea: { name: "Telemea de vacă", category: "Lactate", unit: "g", image: 6 },
  unt_82: { name: "Unt 82% grăsime", category: "Lactate", unit: "g", image: 7 },
  rosii: { name: "Roșii pe ciorchine", category: "Legume & Fructe", unit: "g", image: 8 },
  castraveti: { name: "Castraveți cornichon", category: "Legume & Fructe", unit: "g", image: 9 },
  cartofi: { name: "Cartofi albi", category: "Legume & Fructe", unit: "g", image: 10 },
  ceapa: { name: "Ceapă galbenă", category: "Legume & Fructe", unit: "g", image: 11 },
  usturoi: { name: "Usturoi", category: "Legume & Fructe", unit: "g", image: 12 },
  broccoli: { name: "Broccoli proaspăt", category: "Legume & Fructe", unit: "g", image: 13 },
  ardei: { name: "Ardei gras", category: "Legume & Fructe", unit: "g", image: 14 },
  banane: { name: "Banane", category: "Legume & Fructe", unit: "g", image: 15 },
  orez_basmati: { name: "Orez basmati", category: "Cămară", unit: "g", image: 16 },
  paste_penne: { name: "Paste penne rigate", category: "Cămară", unit: "g", image: 17 },
  ulei_floarea_soarelui: { name: "Ulei de floarea-soarelui", category: "Cămară", unit: "ml", image: 18 },
  paine_integrala: { name: "Pâine integrală", category: "Brutărie", unit: "g", image: 19 },
  conserva_ton: { name: "Ton în suc propriu", category: "Cămară", unit: "g", image: 20 },
  fasole_rosie: { name: "Fasole roșie", category: "Cămară", unit: "g", image: 21 },
  avocado: { name: "Avocado Hass", category: "Legume & Fructe", unit: "buc", image: 22 },
  ovaz: { name: "Fulgi de ovăz", category: "Cămară", unit: "g", image: 23 },
  smantana: { name: "Smântână 20%", category: "Lactate", unit: "g", image: 24 },
} as const satisfies Record<string, CanonicalIngredient>;
export type Id = keyof typeof ingredients;
export const ids = Object.keys(ingredients) as Id[];
export type Offer = {
  id: string;
  store: Store;
  ingredient: Id;
  name: string;
  brand: string;
  size: number;
  price: number;
  regular: number;
  from: string;
  to: string;
  demo: boolean;
  // An undated online price can only be used for estimates on the day it was seen.
  observed?: true;
  source?: { url: string; page: number; catalogHash: string };
};
export const zone = "Europe/Bucharest";
export function today(date = new Date()) {
  return date.toLocaleDateString("sv-SE", { timeZone: zone });
}
export function shift(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
}
export function startOfWeek(day: string) {
  return shift(day, -((new Date(day).getUTCDay() + 6) % 7));
}
const months = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sept", "oct", "nov", "dec"];
export function shortDate(date: string) {
  return Number(date.slice(-2)) + " " + months[Number(date.slice(5, 7)) - 1];
}
export function range(from: string, to: string) {
  return (
    (from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(-2)) : shortDate(from)) + " – " + shortDate(to)
  );
}
export function active(o: Offer, date: string) {
  return o.from <= date && o.to >= date;
}
export function money(bani: number) {
  return (Math.round(bani) / 100).toFixed(2).replace(".", ",");
}
export function discount(o: Offer) {
  return Math.round((100 * (o.regular - o.price)) / o.regular);
}
