import { comparable, categoryOf } from "../src/lib/catalog";
import { optimize, unitPrice, quantity } from "../src/lib/pricing";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { today, shift, type Store } from "../src/lib/catalog";
import { feed } from "../src/lib/db";
import { syncStore } from "../src/lib/sync";
import { freshful, freshfulPage } from "../src/lib/sync/freshful";
import { departmentOffers, sezamoPage } from "../src/lib/sync/sezamo";
import { bringoDeals, bringoPage, woltPage } from "../src/lib/sync/delivery";
import { auchanPromotions, vegetablePage } from "../src/lib/sync/auchan-online";
import { onlineId, splitPack, storefront } from "../src/lib/sync/storefront";
import { froo } from "../src/lib/sync/retailers";
import { checked, observedPrice } from "../src/lib/sync/prices";
import { coverage } from "../scripts/coverage";

beforeEach(() => {
  vi.stubEnv("DB_FILE", ":memory:");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-24T21:59:59Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function htmlFor(data: Record<string, unknown>) {
  const queries = Object.entries(data).map(([key, data]) => ({
    queryKey: [key],
    state: { data },
  }));
  return (
    '<script id="__NEXT_DATA__">' +
    JSON.stringify({ props: { pageProps: { dehydratedState: { queries } } } }) +
    "</script>"
  );
}
const campaign = {
  code: "promo-campanie-hot-test",
  startsAt: "2026-12-21",
  endsAt: "2026-12-27",
};
const oats = {
  name: "Fulgi de ovăz 500g",
  brand: "Fortin",
  slug: "123-ovaz",
  isAvailable: true,
  maxAvailableQuantity: 8,
  currencyCode: "RON",
  price: 6.99,
  originalPrice: 8.99,
  unitPriceLabel: "13,98 Lei/kg",
  isGift: false,
  geniusPrice: null,
  saveMe: null,
  bmsmInfo: null,
  activePromotion: {
    name: "Preț redus",
    code: campaign.code,
    targetQuantity: null,
  },
  label: { text: "-22%" },
  breadcrumbs: [{ code: "9" }],
};
const freshPage = (n: number, items: unknown[]) =>
  htmlFor({
    promotion: {
      type: "products",
      payload: { ...campaign, page: n, pages: 2, items },
    },
  }) + '<a href="/p/123-ovaz">';
it("follows the advertised Freshful campaign pages and accepts only single-unit prices", async () => {
  const base = "https://www.freshful.ro/oferte";
  const urls: string[] = [];
  const [c] = await freshful(base, async (url) => {
    urls.push(url);
    if (url === base)
      return htmlFor({
        promotions: [campaign, { ...campaign, code: "genius-deals" }],
      });
    return url.endsWith("/p2") ? freshPage(2, [oats]) : freshPage(1, []);
  });
  expect(urls).toEqual([base, base + "/" + campaign.code, base + "/" + campaign.code + "/p2"]);
  expect(
    checked({ ...c, validFrom: campaign.startsAt, validTo: campaign.endsAt }, c.prices![0])?.data,
  ).toMatchObject({
    ingredient: "ovaz",
    size: 500,
    price: 699,
    regular: 899,
    source: { url: "https://www.freshful.ro/p/123-ovaz", page: 2 },
  });
  const [granola] = freshfulPage(
    freshPage(1, [{ ...oats, name: "Granola din fulgi de ovăz 500g" }]),
    campaign.code,
    1,
  ).rows;
  if (!("regular" in granola)) throw Error("missing sale");
  expect(
    checked({ ...c, validFrom: campaign.startsAt, validTo: campaign.endsAt }, granola)?.data,
  ).toMatchObject({ ingredient: null, unit: "g", size: 500 });
  const bad = [
    { isAvailable: false },
    { maxAvailableQuantity: 0 },
    { slug: "123-hidden" },
    { geniusPrice: 5 },
    { bmsmInfo: { quantity: 2 } },
    { activePromotion: { ...oats.activePromotion, code: "other" } },

    { unitPriceLabel: "13,98 Lei/l" },
  ];
  expect(
    freshfulPage(
      freshPage(
        1,
        bad.map((d) => ({ ...oats, ...d })),
      ),
      campaign.code,
      1,
    ).rows,
  ).toEqual([]);
  expect(() => freshfulPage(freshPage(1, []), campaign.code, 2)).toThrow("pagina");
});

const ron = (full: number) => ({ full, currency: "RON" });
const sale = {
  type: "sale",
  active: true,
  price: ron(14.26),
  priceForUnit: ron(9.51),
  originalPrice: ron(18.29),
  discountPercentage: 22,
  startedAt: "2026-12-15 23:14:00",
  endsAt: "2026-12-31 22:59:00",
  multipackNeedAmount: null,
  codeActivationId: null,
  welcomePrice: false,
  multiProductPromoId: null,
  mealDeal: null,
  soonExpirationType: null,
  relatedMealDeals: [],
  silent: false,
};
const milk = {
  productId: 21,
  productName: "Lapte 3.5% PET",
  textualAmount: "1,5 l",
  unit: "l",
  baseLink: "21-lapte",
  companyId: 1,
  inStock: true,
  archived: false,
  premiumOnly: false,
  immediateConsumption: false,
  unavailabilityReason: null,
  deliveryRestriction: null,
  semicaliber: false,
  maxBasketAmount: 20,
  categories: [{ id: 631, level: 0, nameId: "lactate" }],
  price: ron(18.29),
  pricePerUnit: ron(12.19),
  sales: [sale],
};
const sezamo = (productList: unknown[]) =>
  'Zona București <a aria-label="până la 31/12" href="/21-lapte">' +
  htmlFor({ searchWithMetadata: { productList } });
it("verifies the Sezamo store zone, card date, availability, currency and promotion conditions", () => {
  const rows = sezamoPage(sezamo([milk]), "lapte_3_5");
  expect(rows).toMatchObject([{ price: 14.26, regular: 18.29, from: "2026-12-15", to: "2026-12-31" }]);
  const conditions = [
    { type: "premium" },
    { type: "expiration" },
    { multipackNeedAmount: 2 },
    { codeActivationId: 1 },
    { welcomePrice: true },
    { price: { full: 5, currency: "EUR" } },
  ];
  expect(
    sezamoPage(
      sezamo([
        ...conditions.map((d) => ({ ...milk, sales: [{ ...sale, ...d }] })),
        { ...milk, premiumOnly: true },
        { ...milk, inStock: false },
        { ...milk, semicaliber: true },
        { ...milk, companyId: 2 },
      ]),
      "lapte_3_5",
    ),
  ).toEqual([]);
  expect(sezamoPage(sezamo([milk]).replace("31/12", "30/12"), "lapte_3_5")).toEqual([]);
  expect(() => sezamoPage(sezamo([milk]).replace("București", "Iași"), "lapte_3_5")).toThrow("București");
  const [regular] = sezamoPage(sezamo([{ ...milk, sales: [] }]), "lapte_3_5");
  expect(regular.price).toBe(18.29);
  expect(regular).not.toHaveProperty("percent");
});

it("ties Bringo cards to Orhideea, rejecting mismatched or conditional listings", () => {
  const html =
    'Splaiul Independentei 210-210B, Bucuresti <div class="box-product" data-cnstrc-item-name="Fulgi de ovaz 500g" data-cnstrc-item-price="5.59">' +
    '<a href="/ro/carrefour_orhideea/products/p/42" class="bringo-product-name">Fulgi de ovaz 500g</a>' +
    '"storeName": "Carrefour Orhideea"<div class="bringo-product-price">5,59 RON</div><button class="js-add-to-cart-btn" data-product-id="42">';
  expect(bringoPage(html, "ovaz")).toEqual([
    {
      name: "Fulgi de ovaz",
      size: "500g",
      price: 5.59,
      page: 1,
      url: "https://www.bringo.ro/ro/carrefour_orhideea/products/p/42",
    },
  ]);
  for (const [a, b] of [
    ["Orhideea", "Iasi Felicia"],
    ["5,59", "3,99"],
    ["<button", '<button data-type="AFG"'],
    ["/42", "/43"],
  ])
    expect(bringoPage(html.replace(a, b), "ovaz")).toEqual([]);
});

it("uses only linked items from the specific Profi location on Wolt", () => {
  const slug = "profi-bd-timisoara-101-bucuresti-3717",
    path = "/ro/rou/bucharest/venue/" + slug;
  const item = {
    id: "1234567890abcdefabcdefab",
    name: "Ceapa galbena vrac",
    price: 239,
    disabled_info: null,
    is_wolt_plus_only: false,
    min_quantity_per_purchase: null,
    options: [],
    restrictions: [],
    unit_info: null,
    unit_price: null,
    sell_by_weight_config: {
      grams_per_step: 500,
      input_type: "grams",
      price_per_kg: 239,
    },
  };
  const items = [
    item,
    { ...item, is_wolt_plus_only: true },
    { ...item, min_quantity_per_purchase: 3 },
    { ...item, price: 199 },
  ];
  const queries = [
    {
      queryKey: ["venue-assortment", "category", slug],
      state: { data: { pages: [{ items }] } },
    },
  ];
  const html =
    '<a href="' +
    path +
    "/ceapa-itemid-" +
    item.id +
    '"><script class="query-state">' +
    JSON.stringify({ queries, currency: "RON" }) +
    "</script>";
  expect(woltPage(html, "https://wolt.com" + path)).toMatchObject([{ price: 2.39, size: "per kg" }]);
  expect(woltPage(html.replace("ceapa-itemid", "hidden"), "https://wolt.com" + path)).toEqual([]);
});

it("checks Auchan online stock and the printed kilogram rate, ignoring sentinel end dates", () => {
  const item = {
    "@type": "Product",
    "@id": "https://www.auchan.ro/castraveti/p",
    name: "Castraveti Cornichon, +/- 1 kg",
    offers: {
      offers: [
        {
          price: 13.99,
          priceCurrency: "RON",
          priceValidUntil: "2099-12-31",
          availability: "http://schema.org/InStock",
          seller: { name: "Auchan Romania" },
        },
      ],
    },
  };
  const text =
    '<script type="application/ld+json">' +
    JSON.stringify({ "@type": "ItemList", itemListElement: [{ item }] }) +
    '</script><section aria-label="Produs' +
    item.name +
    '"><a href="/castraveti/p">In stoc 13 , 99 lei 13,99 lei/kg Adaugă în coș</a></section>';
  const [p] = vegetablePage(text);
  expect(p).toMatchObject({
    name: "Castraveti Cornichon",
    size: "per kg",
    price: 13.99,
  });
  expect(p).not.toHaveProperty("to");
  expect(vegetablePage(text.replace("InStock", "OutOfStock"))).toEqual([]);
  expect(vegetablePage(text.replace("13 , 99", "12 , 99"))).toEqual([]);
});

it("accepts fixed Froo reductions but rejects from-prices and app prices", () => {
  const html =
    'data-term-slug="frooferta"><div class="product-item"><div class="product-price--has-promotion-price">' +
    '<span class="product-price__discount">-15%</span><span class="product-price__text--main">10</span>' +
    '<span class="product-price__text--decimal">49</span><span class="product-price__base-main">12</span>' +
    '<span class="product-price__base-decimal">39</span><h3 class="product-item-content__title">Telemea de vacă</h3>' +
    '<p class="product-item-content__informations">200g</p>Promoția este valabilă în perioada 23.12.2026 &#8211; 5.01.2027';
  const [c] = froo(html, "https://froo.ro/frooferta/");
  expect(checked(c, c.prices![0])?.data).toMatchObject({
    size: 200,
    price: 1049,
    regular: 1239,
    to: "2027-01-05",
  });
  for (const extra of ["De la:", "product-price--has-app-price"])
    expect(() => froo(html.replace("</span>", "</span>" + extra), "https://froo.ro/frooferta/")).toThrow();
});

it("rejects lookalike ingredients, mixed sizes and prepared food", () => {
  for (const name of [
    "Ouă M-L",
    "Șuncă din piept de pui",
    "Chiftele piept pui",
    "Carne tocata vita si miel",
    "Kefir din lapte de vacă 3,5%",
    "Granola din fulgi de ovaz",
    "Paine alba fulgi de ovaz",
    "Ulei de floarea soarelui cu piper",
    "Castraveti cornichon in saramura",
    "Orez basmati & salbatic",
  ])
    expect(onlineId(name)).toBeUndefined();
  for (const text of [
    "Fulgi de ovaz 2x500g",
    "Oua M 10 buc + 2 buc",
    "Unt 82% 100-200g",
    "Broccoli minim 500g",
  ])
    expect(splitPack(text)).toBeUndefined();
});

it("isolates daily observations, corrects the same SKU, and expires observations at local midnight", async () => {
  const store: Store = "Sezamo",
    src = "https://www.sezamo.ro/cautare";
  const [deal] = sezamoPage(sezamo([milk]), "lapte_3_5");
  const o = {
    name: "Fulgi de ovăz",
    size: "500 g",
    url: "https://www.sezamo.ro/22-ovaz",
    price: 5,
    page: 1,
  };
  const c = storefront(store, src, [o, o, deal]);
  const sync = (batch: typeof c) => syncStore(store, { liveOnly: true, discover: async () => [batch] });
  expect(c.observations).toHaveLength(1);
  expect(storefront(store, src, [o, { ...o, price: 4 }]).observations).toEqual([]);
  expect(observedPrice(c, { ...o, url: "https://invalid.example/" }, today())).toBeUndefined();
  expect(await sync(c)).toBe("OK");
  expect(await sync(c)).toBe("Neschimbat");
  expect(feed({ allowDemo: false }).data.map((o) => o.price)).toEqual([1426]);
  const all = () => feed({ allowDemo: false, includeObserved: true }).data;
  expect(coverage(all(), today())).toMatchObject({
    deals: { prices: 1 },
    all: { prices: 2 },
  });
  expect(await sync(storefront(store, src, [{ ...o, price: 4 }]))).toBe("Prețuri online");
  expect(all()).toMatchObject([{ price: 400, observed: true }]);
  expect(await sync(c)).toBe("OK");
  vi.setSystemTime(new Date("2026-12-24T22:00:00Z"));
  expect(all().map((o) => o.price)).toEqual([1426]);
  expect(coverage(all(), shift(today(), 8)).all.prices).toBe(0);
});

it("publishes unrelated products without treating them as recipe ingredients or comparable to one another", async () => {
  const src = "https://www.freshful.ro/oferte";
  const price = {
    name: "Cafea boabe",
    size: "250 g",
    price: 15,
    regular: 20,
    percent: 25,
    page: 1,
    from: today(),
    to: shift(today(), 2),
    url: "https://www.freshful.ro/p/1-cafea",
  };
  const c = storefront("Freshful", src, [
    price,
    {
      ...price,
      name: "Detergent lichid",
      size: "1 L",
      url: "https://www.freshful.ro/p/2-detergent",
    },
  ]);
  expect(await syncStore("Freshful", { liveOnly: true, discover: async () => [c] })).toBe("OK");
  const items = feed({ allowDemo: false }).data.filter((o) => o.store === "Freshful");
  expect(items).toHaveLength(2);
  expect(items.map(categoryOf)).toEqual(["Băuturi", "Casă & îngrijire"]);
  expect(items[0].ingredient).toBeNull();
  expect(comparable(items[0], items[1])).toBe(false);
  expect(comparable(items[0], { ...items[0], store: "Lidl", size: 500 })).toBe(true);
  expect(unitPrice(items[0])).toBe(6000);
  expect(quantity(items[1], items[1].size)).toBe("1 L");
  expect(coverage(items, today()).deals).toMatchObject({
    prices: 2,
    ingredients: 0,
    baskets: [],
  });
  expect(optimize({ ovaz: 100 }, items).split).toBeUndefined();
});
it("checks Bringo's displayed discount against the SKU and keeps undated price cuts out of weekly deals", () => {
  const html =
    'Splaiul Independentei 210-210B, Bucuresti <div class="box-product" data-cnstrc-item-name="Cafea 250g" data-cnstrc-item-price="15"><a href="/ro/carrefour_orhideea/products/p/42"><div class="discount-percentage">-25%</div>"storeName": "Carrefour Orhideea"<div class="bringo-product-price">15,00 RON</div><button class="js-add-to-cart-btn" data-product-id="42">items: {"item_name":"Cafea 250g","currency":"RON","item_id":42,"price":1500,"initial_price":2000,"discount":500,"discount_rate":"25%"}\n';
  const [p] = bringoDeals(html, 2);
  const c = storefront("Bringo", "https://www.bringo.ro/", [p]);
  const o = observedPrice(c, p, today())!;
  expect(o).toMatchObject({
    ingredient: null,
    observed: true,
    regular: 2000,
    price: 1500,
    to: today(),
  });
  expect(coverage([o], today()).deals.prices).toBe(0);
  expect(coverage([o], shift(today(), 1)).all.prices).toBe(0);
  for (const bad of [
    html.replace("-25%", "-50%"),
    html.replace("1500", "1200"),
    html.replace("<button", '<button data-type="AFG"'),
  ])
    expect(bringoDeals(bad, 2)).toEqual([]);
});

it("imports Auchan public markdowns, rejecting club prices and ignoring sentinel expiry dates", () => {
  const offer = {
    IsAvailable: true,
    AvailableQuantity: 5,
    Price: 10,
    ListPrice: 20,
    PriceWithoutDiscount: 10,
    DiscountHighLight: [],
    Teasers: [],
    PromotionTeasers: [],
    PriceValidUntil: "2099-12-31",
  };
  const product = (patch: object) => ({
    productName: "Pasta de dinti, 75 ml",
    link: "https://www.auchan.ro/pasta-de-dinti/p",
    productClusters: { "4566": "Categorie Promotii" },
    categories: ["/Ingrijire personala/"],
    "Nume unitate": ["l"],
    "Cantitate unitate": ["0.075"],
    items: [
      {
        measurementUnit: "un",
        unitMultiplier: 1,
        sellers: [
          {
            sellerName: "Auchan Romania",
            commertialOffer: { ...offer, ...patch },
          },
        ],
      },
    ],
  });
  const rows = auchanPromotions(
    [
      {},
      { DiscountHighLight: ["MyCLUB"] },
      { PriceWithoutDiscount: 20 },
      { AvailableQuantity: 0 },
      { ListPrice: 10 },
    ].map(product),
    1,
  );
  expect(rows).toHaveLength(1);
  const c = storefront("Auchan online", "https://www.auchan.ro/", rows);
  expect(observedPrice(c, rows[0], today())).toMatchObject({
    name: "Pasta de dinti",
    ingredient: null,
    size: 75,
    price: 1000,
    regular: 2000,
    observed: true,
    to: today(),
  });
});

it("limits department-only Sezamo prices to observations and verifies the visible expiry", () => {
  const caption = "-25 % până la 3/1";
  const html =
    'Zona București <a aria-label="' +
    caption +
    '" href="/10232-mozzarella">' +
    htmlFor({
      productCardsInfosLoading: [
        {
          productId: 10232,
          slug: "mozzarella",
          name: "Mozzarella",
          textualAmount: "125 g",
          weightedItem: false,
          archived: false,
          stock: { availabilityStatus: "AVAILABLE", maxAvailableAmount: 2 },
          badges: [{ position: "PRICE", text: caption, link: null }],
          prices: {
            originalPrice: 5.49,
            salePrice: 4.11,
            unitPrice: 32.88,
            saleValidTill: "2027-01-03T22:59:00+01:00",
            saleText: "-25 %",
            currency: "RON",
          },
        },
      ],
    });
  const rows = departmentOffers(html, "2027-01-02");
  expect(rows).toMatchObject([{ price: 4.11, markdown: { regular: 5.49, percent: 25, skipRecipe: true } }]);
  expect(rows[0]).not.toHaveProperty("from");
  expect(departmentOffers(html, "2027-01-04")).toEqual([]);
  expect(departmentOffers(html.replace("3/1", "2/1"), "2027-01-02")).toEqual([]);
});
