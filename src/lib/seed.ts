import { ids, ingredients, demoStores, shift, type Offer, type Id } from "./catalog";
// Standard pack, winning pack price in bani, winning chain, discount and brand.
const prices: Record<Id, [number, number, number, number, string]> = {
  piept_de_pui: [1000, 2199, 0, 29, "Puiul Gospodarului"],
  pulpe_de_pui: [1000, 1299, 0, 37, "Fragedo"],
  carne_tocata: [500, 1599, 0, 32, "Angus"],
  iaurt_grecesc: [400, 540, 3, 34, "Olympus"],
  lapte_3_5: [1000, 499, 4, 41, "Pilos"],
  oua_M: [10, 899, 2, 39, "Ouă de țară"],
  branza_telemea: [350, 999, 3, 35, "Hochland"],
  unt_82: [200, 849, 3, 36, "Albalact"],
  rosii: [1000, 699, 1, 30, ""],
  castraveti: [1000, 649, 1, 23, ""],
  cartofi: [2500, 749, 1, 31, ""],
  ceapa: [1000, 249, 2, 22, ""],
  usturoi: [250, 499, 5, 21, ""],
  broccoli: [500, 449, 1, 42, ""],
  ardei: [500, 599, 1, 33, ""],
  banane: [1000, 549, 6, 36, ""],
  orez_basmati: [1000, 999, 4, 32, "Golden Sun"],
  paste_penne: [500, 449, 5, 40, "Barilla"],
  ulei_floarea_soarelui: [1000, 699, 2, 25, "Bunica"],
  paine_integrala: [500, 399, 2, 31, "Vel Pitar"],
  conserva_ton: [160, 699, 5, 32, "Rio Mare"],
  fasole_rosie: [400, 399, 6, 28, "Bonduelle"],
  avocado: [1, 349, 6, 38, "Hass"],
  ovaz: [500, 349, 4, 32, "Crownfield"],
  smantana: [400, 649, 3, 30, "Covalact"],
};
export function seedOffers(day: string): (Offer & { ingredient: Id })[] {
  return ids.flatMap((id, i) =>
    demoStores.map((store, s) => {
      const [base, min, winner, pct, brand] = prices[id];
      const size =
        s === winner
          ? base
          : id === "piept_de_pui"
            ? [1000, 1000, 600, 500, 700, 800, 500][s]
            : id === "iaurt_grecesc"
              ? [400, 1000, 350, 400, 1000, 400, 350][s]
              : id === "cartofi"
                ? 1000
                : id === "orez_basmati" && (s === 1 || s === 5)
                  ? 500
                  : id === "usturoi" && s === 1
                    ? 100
                    : id === "carne_tocata" && [1, 2, 5, 6].includes(s)
                      ? 750
                      : id === "ceapa" && s === 5
                        ? 500
                        : id === "rosii" && s === 5
                          ? 500
                          : id === "castraveti" && s === 6
                            ? 500
                            : id === "oua_M" && s === 4
                              ? 6
                              : base;
      const factor = s === winner ? 1 : 1.08 + ((s * 7 + i * 13) % 31) / 100;
      const price = Math.round((min * factor * size) / base);
      const regular = Math.round((price * 100) / (100 - (s === winner ? pct : 18 + ((s * 11 + i * 7) % 14))));
      const start = [3, 3, 4, 4, 1, 3, 4][s];
      const from = shift(day, -((new Date(day).getUTCDay() - start + 7) % 7));
      return {
        id: "demo-" + store + "-" + id + "-" + from,
        ingredient: id,
        store,
        size,
        price,
        regular,
        from,
        to: shift(from, 6),
        name: ingredients[id].name,
        brand: s === winner ? brand : "",
        demo: true,
      };
    }),
  );
}
