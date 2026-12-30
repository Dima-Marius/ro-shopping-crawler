import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { shift, today } from "../src/lib/catalog";
import { dashboard, feed } from "../src/lib/db";
import { syncStore } from "../src/lib/sync";
import { LidlFetcher, RetailerHubAutoDiscovery } from "../src/lib/sync/discovery";
import { type Load } from "../src/lib/sync/http";
import { printedRange, type Catalog, sha } from "../src/lib/sync/manifest";
import { checked, identify } from "../src/lib/sync/prices";
import { lidlPage, kauflandPage, megaPage, type Page } from "../src/lib/sync/pdf-text";
import { carrefourPage, kaufland, official, pennyPage } from "../src/lib/sync/retailers";
import { auchanPage } from "../src/lib/sync/auchan";

beforeEach(() => {
  vi.stubEnv("DB_FILE", ":memory:");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

const day = today();
const sample: Catalog = {
  store: "Lidl",
  format: "lidl",
  catalogId: "weekly",
  title: "Catalog",
  sourceUrl: "https://www.lidl.ro/",
  contentHash: sha("fixture"),
  pageImageUrls: [],
  pdfUrl: "https://assets.leaflets.schwarz/a.pdf",
  labels: [],
  validFrom: "2026-12-21",
  validTo: "2026-12-24",
};
const word = (s: string, x: number, y: number, h = 10, w = 30) => ({ s, x, y, h, w });
const page = (words: Page["words"], number = 1): Page => ({ width: 468, height: 794, number, words });
const loadText =
  (text: string): Load =>
  async (_, url) => ({ url, bytes: Buffer.from(text), type: "text/html" });

it("uses the supplied Lidl v4 detail URL and omits regional and unrelated flyers", async () => {
  const base = "https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO";
  const detail = "https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=week&client=lidl";
  const row = {
    name: "Catalogul săptămânal",
    flyerJson: detail,
    regions: [{ type: "national" }],
    status: "current",
    startDate: shift(day, -5),
    offerStartDate: day,
    offerEndDate: shift(day, 5),
  };
  const calls: string[] = [];
  const get: Load = async (_, url) => {
    calls.push(url);
    const data =
      url === base
        ? {
            categories: [
              {
                subcategories: [
                  {
                    flyers: [
                      { ...row, flyerJson: detail + "2", regions: [{ type: "store" }] },
                      { ...row, name: "Jucării", flyerJson: detail + "3" },
                      row,
                    ],
                  },
                ],
              },
            ],
          }
        : { flyer: { startDate: shift(day, -5), pdfUrl: sample.pdfUrl, pages: [{ zoom: "/image.jpg" }] } };
    return { url, type: "application/json", bytes: Buffer.from(JSON.stringify(data)) };
  };
  const result = await new LidlFetcher(get).discover(base, AbortSignal.timeout(1000));
  expect(calls).toEqual([base, detail]);
  expect(result).toMatchObject([
    { format: "lidl", validFrom: day, validTo: shift(day, 5), pdfUrl: sample.pdfUrl },
  ]);
});
it("reads the Lidl back page and checks the price per kg and the shorter period", () => {
  const p = page(
    [
      word("de miercuri, 23.12 până joi, 24.12", 91, 30, 20),
      word("10,99", 242, 413, 80, 136),
      word("-35%", 249, 343, 32),
      word("PILOS", 251, 266),
      word("Telemea de vacă", 251, 278),
      word("400 g", 251, 299, 8),
      word("1 kg = 27,48 lei", 251, 309, 8),
      word("16,99", 384, 369, 16),
    ],
    58,
  );
  expect(lidlPage(sample, p)[0]?.data).toMatchObject({
    demo: false,
    brand: "PILOS",
    price: 1099,
    regular: 1699,
    size: 400,
    from: "2026-12-23",
    to: "2026-12-24",
    source: { page: 58, url: sample.pdfUrl + "#page=58" },
  });
  p.words.push(word("Cu Lidl Plus", 251, 319));
  expect(lidlPage(sample, p)).toEqual([]);
  p.words.pop();
  p.words[5].s = "350 g";
  expect(lidlPage(sample, p)).toEqual([]);
});
it("requires the vine label and uses the date on the facing page", () => {
  const left = page(
    [
      word("8,99", 288, 468, 80, 105),
      word("12,99", 399, 424, 16),
      word("Roșii cherry", 292, 347),
      word("cu ciorchine", 292, 359),
      word("1 kg = 29,96 lei", 292, 368, 8),
      word("-30%", 292, 398, 32),
      word("caserolă 300 g", 297, 330, 11),
    ],
    2,
  );
  const right = page([word("de luni, 21.12 până joi, 24.12", 112, 31, 20)], 3);
  expect(lidlPage({ ...sample, validTo: "2026-12-27" }, left, right)[0]?.data).toMatchObject({
    name: "Roșii cherry cu ciorchine",
    ingredient: "rosii",
    size: 300,
    price: 899,
    to: "2026-12-24",
  });
  left.words.splice(3, 1);
  expect(lidlPage(sample, left, right)).toEqual([]);
});
it("rejects impossible dates and resolves a range spanning New Year", () => {
  expect(printedRange("28.12 – 03.01.2027")).toEqual({ validFrom: "2026-12-28", validTo: "2027-01-03" });
  expect(printedRange("31.02-02.03.2027")).toBeUndefined();
  expect(printedRange("10.10-31.12.2026")).toBeUndefined();
});
it("reads only the regular Kaufland weekly flyer and respects a page ending later", () => {
  const tile =
    '<div data-parameter="catalog" data-offer-start-date="2026-12-21" data-download-url="https://assets.leaflets.schwarz/weekly.pdf" data-aa-detail="21.12.2026 - 27.12.2026_Kaufland">';
  const catalogs = kaufland(tile + tile.replace('"catalog"', '"nonfood"'), "https://www.kaufland.ro/");
  expect(catalogs).toHaveLength(1);
  const p = page(
    [
      word("23.12-29.12.2026", 365, 33, 17),
      word("15,99", 403, 343, 23, 59),
      word("18,49", 419, 323, 12),
      word("-", 402, 305, 26),
      word("13", 412, 305, 26),
      word("%", 439, 305, 26),
      word("GUSTAVI", 323, 318, 9),
      word("Pulpe de pui", 323, 330),
      word("inferioare", 323, 340, 8),
      word("kg", 323, 350, 8),
    ],
    16,
  );
  expect(kauflandPage(catalogs[0], p)[0]?.data).toMatchObject({
    ingredient: "pulpe_de_pui",
    price: 1599,
    regular: 1849,
    size: 1000,
    from: "2026-12-23",
    to: "2026-12-29",
    source: { page: 16 },
  });
  p.words.push(word("Kaufland Card", 354, 300));
  expect(kauflandPage(catalogs[0], p)).toHaveLength(0);
});
function pennyFixture() {
  const values: unknown[] = [];
  function ref(v: unknown): number {
    const entry = Array.isArray(v)
      ? v.map(ref)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ref(x)]))
        : v;
    return values.push(entry) - 1;
  }
  for (const [slug, qty, tag] of [
    ["weekly", 1, "pt-aktion"],
    ["multi", 2, "pt-aktion"],
    ["loyal", 1, "card"],
    ["hidden", 1, "pt-aktion"],
  ]) {
    ref({
      name: "Smântână 20%",
      slug,
      amount: "400",
      volumeLabelShort: "g",
      published: true,
      price: {
        crossed: 609,
        discountPercentage: -13,
        validityStart: day,
        validityEnd: shift(day, 6),
        regular: {
          value: 529,
          perStandardizedQuantity: 1323,
          promotionType: "FROM",
          promotionQuantity: qty,
          tags: [tag],
        },
      },
    });
  }
  return (
    '<li data-product-slug="weekly"><li data-product-slug="multi"><li data-product-slug="loyal"><script id="__NUXT_DATA__">' +
    JSON.stringify(values) +
    "</script>"
  );
}

it("reads Penny's visible Nuxt price references and rejects loyalty-only and multibuy deals", () => {
  const html = pennyFixture();
  expect(pennyPage(html, "https://www.penny.ro/oferte", 1)).toMatchObject([
    { price: 5.29, regular: 6.09, from: day, size: "400 g" },
  ]);
});
it("keeps Penny national page numbers and fails discovery on an incomplete leaflet", async () => {
  const hub = "https://www.penny.ro/oferte";
  const category = "/categorie/oferte-saptamanale";
  const national = "/categorie/oferte-pliant-national";
  const leaflet = new URL(national, hub).href;
  const pages = new Map([
    [hub, `<a href="${category}"></a>`],
    [new URL(category, hub).href, `<a href="${national}"></a>`],
    [leaflet, `<a href="${national}?page=3"></a>` + pennyFixture()],
    [leaflet + "?page=2", pennyFixture()],
    [leaflet + "?page=3", pennyFixture()],
  ]);
  const get: Load = async (store, url, signal) => {
    const html = pages.get(url);
    if (!html) throw Error("missing page");
    return loadText(html)(store, url, signal);
  };
  const discover = () => official("Penny", hub, get)!.discover(hub, AbortSignal.timeout(1000));
  expect(await discover()).toMatchObject([
    {
      sourceUrl: leaflet,
      prices: [
        { page: 1, url: leaflet },
        { page: 2, url: leaflet + "?page=2" },
        { page: 3, url: leaflet + "?page=3" },
      ],
    },
  ]);
  pages.delete(leaflet + "?page=2");
  await expect(discover()).rejects.toThrow("missing page");
});

it("does not turn a legal or accessibility document into a grocery catalog", async () => {
  const get = loadText(
    '<a href="/Accessibility_Statement_Blueprint%20ro.pdf"></a><a href="/Regulament.pdf"></a>',
  );
  expect(
    await new RetailerHubAutoDiscovery("Penny", get).discover(
      "https://www.penny.ro/",
      AbortSignal.timeout(1000),
    ),
  ).toEqual([]);
  await expect(
    official("Penny", "https://www.penny.ro/oferte", get)!.discover(
      "https://www.penny.ro/oferte",
      AbortSignal.timeout(1000),
    ),
  ).rejects.toThrow("Penny");
});
it("matches Penny's in-stil label without accepting a different fat percentage or a yogurt sauce", () => {
  expect(identify("BONI DE TOT IAURT IN STIL GRECESC 10% GRAS")).toBe("iaurt_grecesc");
  expect(identify("Iaurt în stil grecesc 2%")).toBeUndefined();
  expect(identify("Sos cu iaurt în stil grecesc 10%")).toBeUndefined();
});

it("discovers seasonal Carrefour Hyper food issues only for Bucharest and verifies the publication", async () => {
  const hub = "https://carrefour.ro/cataloage";
  const issue = "https://cataloage.carrefour.ro/festiv/page/1";
  const row = {
    title: "HYPER 45 MR Festiv+Pește!",
    status: 1,
    store_type_id: 1,
    regions: ["bucuresti"],
    start_date: day,
    end_date: shift(day, 6),
    catalog_link: issue,
    id_publitas: 42,
  };
  const registry = [
    { ...row, store_type_id: 2 },
    { ...row, regions: ["cluj"] },
    { ...row, title: "HYPER 42 NONFOOD" },
    { ...row, title: "HYPER 40A Special jucării!" },
    row,
  ];
  let id = row.id_publitas;
  const get: Load = async (s, url, signal) => {
    const data =
      url === hub
        ? "app.allCatalogues = " + JSON.stringify(registry) + ";"
        : url === issue
          ? "var data = " + JSON.stringify({ id, slug: "festiv", cacheToken: "a", numPages: 1 }) + ";\n"
          : JSON.stringify([{ pages: [{ number: 1, images: { at1600: "/page.jpg" }, text: "FRESH" }] }]);
    return loadText(data)(s, url, signal);
  };
  const discover = () => official("Carrefour", hub, get)!.discover(hub, AbortSignal.timeout(1000));
  expect(await discover()).toMatchObject([{ sourceUrl: issue, catalogId: "42", prices: [] }]);
  id++;
  await expect(discover()).rejects.toThrow("neconfirmat");
});

it("reads dated Profi highlights when the reader has no PDF, never filling gaps with demo rows", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-12-30T06:00:00Z"));
    const home = "https://www.profi.ro/";
    const hub = home + "reviste-ro/";
    const label = "Promoție valabilă în perioada 26 - 31 Decembrie. În limita stocului disponibil.";
    const slide = label + " <a>Roșii cherry ciorchine 300g</a> 14,99<sup>*</sup> 8 <span>99 lei</span> -40% ";
    const weekly = "Oferte speciale valabile în perioada 26.12-03.01.2027";
    const discover = (card: string, anchor = weekly) => {
      const get: Load = async (s, url, signal) =>
        loadText(
          url === hub
            ? '<iframe src="https://player.flipsnack.com/index.html"></iframe>'
            : card + label + " alt produs " + anchor,
        )(s, url, signal);
      return new RetailerHubAutoDiscovery("Profi", get).discover(hub, AbortSignal.timeout(1000));
    };
    const [c] = await discover(slide);
    expect(checked(c, c.prices![0])?.data).toMatchObject({
      ingredient: "rosii",
      from: "2026-12-26",
      to: "2026-12-31",
      price: 899,
      regular: 1499,
      size: 300,
      source: { url: home, page: 1 },
    });
    for (const invalid of [
      slide.replace("Roșii", "Cu card Roșii"),
      slide.replace("14,99", ""),
      slide.replace("31 Decembrie", "4 Ianuarie"),
      "<script>" + slide + "</script>",
    ])
      await expect(discover(invalid)).rejects.toThrow("Flipsnack");
    await expect(discover(slide, "")).rejects.toThrow("Flipsnack");
    await expect(discover(slide, weekly + " " + weekly.replace("26.12", "25.12"))).rejects.toThrow("Flipsnack");
  } finally {
    vi.useRealTimers();
  }
});

it("reads only contiguous, single-purchase Carrefour price blocks", () => {
  const block = "-15%\n39LEI99\n\n3399\nLEI\n\nTelemea de vacă în saramură,\nCarrefour Extra\n1 kg\n";
  expect(carrefourPage(block, 16)).toMatchObject([{ price: 33.99, regular: 39.99, page: 16, size: "1 kg" }]);
  expect(carrefourPage("1+1\n" + block, 16)).toEqual([]);
  expect(carrefourPage(block.replace("3399", "-20%\n3399"), 16)).toEqual([]);
});
it("separates Auchan columns, strips the date header and refuses a card badge", () => {
  const words = [
    word("VALABILITATE OFERTĂ: MIERCURI 16.12 JOI 31.12.2026", 300, 202, 11.85),
    word("DELACO", 303, 226, 14),
    word("TELEMEA VACĂ", 303, 239, 13),
    word("400G", 303, 263, 13),
    word("30%", 502, 272, 42),
    word("2439", 447, 331, 30),
    word("1699", 485, 301, 63),
    word("1299", 213, 301, 63),
  ];
  const data = {
    page_number: 1,
    page_width: 595,
    words: words.map(({ s, x, y, h }) => ({ text: s, x, y, height: h })),
  };
  const c: Catalog = {
    ...sample,
    store: "Auchan",
    validFrom: "2026-12-16",
    validTo: "2026-12-31",
    pageImageUrls: ["https://eu1.digital-catalogue.com/page.webp"],
  };
  expect(auchanPage(c, data, 1).map((o) => o.data)).toMatchObject([
    { name: "TELEMEA VACĂ", size: 400, price: 1699, regular: 2439 },
  ]);
  data.words.push({ text: "CARD", x: 515, y: 320, height: 10 });
  expect(auchanPage(c, data, 1)).toEqual([]);
});
it("uses Mega Image's page footnote and separates fractional digits from the main price", () => {
  const c: Catalog = {
    ...sample,
    store: "Mega Image",
    validFrom: "2026-12-24",
    validTo: "2027-01-03",
    pdfUrl: "https://view.publitas.com/weekly.pdf",
  };
  const p = page(
    [
      word("PRÉSIDENT", 175, 326, 9),
      word("TELEMEA DE VACĂ,", 175, 336, 9),
      word("350G", 175, 346, 9),
      word("-20", 190, 376, 28),
      word("20,99", 160, 375),
      word("16", 157, 414, 38),
      word("79", 187, 401, 20),
      word("47,97 LEI/KG", 174, 430, 8),
      word("Prețuri valabile în perioada 28.12.2026 – 03.01.2027", 53, 817, 7),
    ],
    19,
  );
  expect(megaPage(c, p)[0]?.data).toMatchObject({
    from: "2026-12-28",
    to: "2027-01-03",
    price: 1679,
    size: 350,
  });
  p.words.push(word("CARD CONNECT", 184, 431));
  expect(megaPage(c, p)).toEqual([]);
});
it("reads the side label on the overlapping Mega Image issue and excludes Connect and ambiguous cards", () => {
  const c: Catalog = {
    ...sample,
    store: "Mega Image",
    format: "mega",
    validFrom: "2026-12-17",
    validTo: "2026-12-27",
    pdfUrl: "https://view.publitas.com/weekly.pdf",
  };
  const p = page(
    [
      word("OLYMPUS", 313, 610, 9),
      word("IAURT CU SPECIFIC GRECESC,", 313, 620, 9),
      word("10% GRĂSIME, 900G", 313, 630, 9),
      word("-10", 437, 601, 28),
      word("22,99", 407, 600),
      word("20", 403, 639, 38),
      word("69", 433, 626, 20),
      word("22,99 LEI/KG", 421, 655, 8),
      word("Prețuri valabile în perioada 17.12 – 27.12.2026", 53, 817, 7),
    ],
    18,
  );
  expect(megaPage(c, p)[0]?.data).toMatchObject({
    ingredient: "iaurt_grecesc",
    price: 2069,
    regular: 2299,
    size: 900,
    to: "2026-12-27",
  });
  p.words.push(word("CARD CONNECT", 455, 640, 6));
  expect(megaPage(c, p)).toEqual([]);
  p.words.pop();
  p.words[2].x += 8;
  expect(megaPage(c, p)).toEqual([]);
});
it("recovers Mega Image through its public publisher without accepting another group or changing the hash", async () => {
  const hub = "https://revista.mega-image.ro/";
  const publisher = "https://view.publitas.com/mega-image/";
  const slug = "rev-nr-51-2026_e-comm";
  const pub = {
    id: 3632708,
    groupId: 33459,
    slug,
    config: { downloadPdfUrl: "https://view.publitas.com/33459/3632708/pdfs/issue.pdf" },
  };
  let blocked = false;
  const get: Load = async (s, url, signal) => {
    if (url !== hub && url !== publisher) throw Error("HTTP 404");
    if (blocked && url === hub) throw Error("HTTP 403 · revista.mega-image.ro");
    return loadText("var data = " + JSON.stringify(pub) + ";\n")(s, url + slug + "/", signal);
  };
  const discover = () => official("Mega Image", hub, get)!.discover(hub, AbortSignal.timeout(1000));
  const [direct] = await discover();
  blocked = true;
  expect(await discover()).toMatchObject([
    { sourceUrl: publisher + slug + "/", contentHash: direct.contentHash, format: "mega" },
  ]);
  pub.groupId++;
  await expect(discover()).rejects.toThrow("identitatea");
  pub.groupId--;
  pub.id++;
  await expect(discover()).rejects.toThrow("identitatea");
});

it("checks previous magazine identity and dates before including an overlapping issue", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2026-12-24T05:00Z"));
    const root = "https://revista.mega-image.ro/";
    const pub = (id: number, groupId: number) =>
      "var data = " +
      JSON.stringify({
        id,
        groupId,
        slug: "rev-nr-" + id + "-2026_e-comm",
        cacheToken: "abc",
        config: { downloadPdfUrl: "https://view.publitas.com/" + id + ".pdf" },
      }) +
      ";\n";
    let group = 1;
    const get: Load = async (s, url, signal) =>
      loadText(
        url === root
          ? pub(51, 1)
          : url.includes("spreads.json")
            ? JSON.stringify([{ pages: [{ text: "Nr. 50 17.12 - 27.12.2026" }] }])
            : pub(50, group),
      )(s, url, signal);
    const discover = () => official("Mega Image", root, get)!.discover(root, AbortSignal.timeout(1000));
    expect((await discover()).map((c) => c.catalogId)).toEqual(["51", "50"]);
    group = 2;
    expect(await discover()).toHaveLength(1);
    group = 1;
    vi.setSystemTime(new Date("2026-12-27T22:00Z"));
    expect(await discover()).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});
it("checks the last printed Mega Image issue when weekly numbering resets in January", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date("2027-01-02T10:00:00Z"));
    const root = "https://revista.mega-image.ro/";
    const last = root + "rev-nr-51-2026_e-comm/";
    const get: Load = async (s, url, signal) => {
      if (url === last + "spreads.json?version=abc")
        return loadText('[{"pages":[{"text":"Nr. 51 24.12.2026 - 03.01.2027"}]}]')(s, url, signal);
      if (url !== root && url !== last) throw Error("HTTP 404");
      const pub = {
        id: url === root ? 101 : 51,
        groupId: 33459,
        slug: url === root ? "rev-nr-01-2027_e-comm" : "rev-nr-51-2026_e-comm",
        cacheToken: "abc",
        config: { downloadPdfUrl: url + "catalog.pdf" },
      };
      return loadText("var data = " + JSON.stringify(pub) + ";\n")(s, url, signal);
    };
    const discover = () => official("Mega Image", root, get)!.discover(root, AbortSignal.timeout(1000));
    expect((await discover()).map((c) => c.catalogId)).toEqual(["101", "51"]);
    vi.setSystemTime(new Date("2027-01-04T10:00:00Z"));
    expect(await discover()).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});

it("rejects incompatible variants, prices, units and sources", () => {
  for (const name of [
    "Telemea de oaie",
    "Smântână 15%",
    "Lapte 3,7%",
    "Sos cu usturoi",
    "Cartofi roșii",
    "Pui grill",
    "Iaurt grecesc 7%",
  ])
    expect(identify(name)).toBeUndefined();
  const price = { name: "Banane", price: 4.99, regular: 6.99, percent: 28, size: "per kg", page: 1 };
  expect(checked(sample, price)?.data.size).toBe(1000);
  for (const delta of [
    { price: NaN },
    { regular: 4.99 },
    { size: "1 L" },
    { percent: 20 },
    { page: 0 },
    { from: "2026-12-01" },
    { url: "https://invalid.example/" },
  ])
    expect(checked(sample, { ...price, ...delta })).toBeUndefined();
});
it("only counts active sourced offers, even after errors, a future import and a duplicate", async () => {
  const c: Catalog = {
    ...sample,
    store: "Penny",
    format: "structured",
    validFrom: day,
    validTo: shift(day, 6),
    prices: [
      {
        name: "Smântână 20%",
        price: 5.29,
        regular: 6.09,
        percent: 13,
        size: "400 g",
        page: 1,
        url: "https://www.penny.ro/oferte",
      },
    ],
  };
  const run = (o: Catalog) => syncStore("Penny", { liveOnly: true, discover: async () => [o] });
  expect(await run({ ...c, prices: [] })).toBe("Eroare");
  expect(await run({ ...c, validFrom: shift(day, 1), contentHash: sha("future") })).toBe("Programat");
  expect(feed({ allowDemo: false }).data).toEqual([]);
  expect(await run(c)).toBe("OK");
  expect(await run(c)).toBe("Neschimbat");
  expect(feed().data).toMatchObject([{ demo: false, price: 529 }]);
  expect(
    await syncStore("Profi", {
      liveOnly: true,
      discover: async () => {
        throw Error("HTTP 403");
      },
    }),
  ).toBe("Eroare");
  const profi = dashboard().info.find((s) => s.store === "Profi")!;
  expect(profi.success).toBeUndefined();
  expect(profi.history[0].items).toBe(0);
});
