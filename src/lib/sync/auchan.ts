import { z } from "zod";
import { allowed, load } from "./http";
import { printedRange, sha, type Catalog } from "./manifest";
import { checked, type Verified } from "./prices";

const layout = z.object({
  pages: z.object({
    pagesNumber: z.number().int().positive().max(100),
    list: z
      .array(
        z.object({
          filename: z.string().regex(/^\d+$/),
          version: z
            .string()
            .regex(/^[\w-]+$/)
            .nullable(),
          status: z.literal("ready"),
          words: z.literal("json"),
          file_type: z.enum(["webp", "jpg"]),
        }),
      )
      .max(100),
  }),
});
const pageSchema = z.object({
  page_number: z.number(),
  page_width: z.number().positive(),
  words: z.array(z.object({ text: z.string(), x: z.number(), y: z.number(), height: z.number() })).max(5000),
});
type Words = z.infer<typeof pageSchema>;

export async function discoverAuchan(getText: (url: string) => Promise<string>): Promise<Catalog[]> {
  const hub = await getText("https://www.auchan.ro/cataloagele-auchan/catalog-auchan");
  const sourceUrl = hub.match(
    /<iframe[^>]+src="(https:\/\/eu1\.digital-catalogue\.com\/view\/auchan-romania-sa\/[^"]+)"/i,
  )?.[1];
  if (!sourceUrl) throw Error("Auchan · lipsește catalogul digital");
  const html = await getText(sourceUrl);
  const base = html.match(/data_path:\s*'(https:\/\/eu1\.digital-catalogue\.com\/storage\/[^']+\/)'/)?.[1];
  const raw = html.match(/\bpages:\s*(\{"pages":.+\})/);
  if (!base || !raw) throw Error("Auchan · manifest necunoscut");
  const { pages } = layout.parse(JSON.parse(raw[1]));
  if (pages.pagesNumber !== pages.list.length) throw Error("Auchan · catalog incomplet");
  const paths = pages.list.map(
    (p) => base + "common/data/" + (p.version ? p.version + "/" : "") + p.filename,
  );
  const pageImageUrls = paths.map((u, i) => u + "." + pages.list[i].file_type),
    wordUrls = paths.map((u) => u + ".json");
  if (![...pageImageUrls, ...wordUrls].every((u) => allowed("Auchan", u)))
    throw Error("Domeniu Auchan invalid");
  const cover = pageSchema.parse(JSON.parse(await getText(wordUrls[0])));
  const window = printedRange(
    cover.words
      .slice(0, 20)
      .map((w) => w.text)
      .join(" "),
  );
  if (!window) throw Error("Auchan · perioadă necunoscută");
  return [
    {
      store: "Auchan",
      format: "auchan",
      sourceUrl,
      catalogId: base,
      title: "Catalog Auchan",
      ...window,
      pageImageUrls,
      wordUrls,
      labels: [],
      contentHash: sha(JSON.stringify([pages, base, window])),
    },
  ];
}

export function auchanPage(c: Catalog, data: Words, page: number) {
  const output: Verified[] = [];
  // Inserted versions can reuse a filename. Preserve the viewer position
  // while checking the text asset against its original file number.
  const filename = c.wordUrls?.[page - 1]?.match(/\/(\d+)\.json$/)?.[1];
  if (data.page_number !== page && data.page_number !== Number(filename))
    throw Error("Auchan · număr de pagină incorect");
  const header = data.words
    .slice(0, 24)
    .map((t) => t.text)
    .join(" ");
  const window = printedRange(header);
  if (!window || !/valabilitate ofert/i.test(header)) return output;
  // Accept the two-column template only. Both prices are printed as integer
  // bani at different font sizes, with a large percentage immediately above.
  const scale = 595 / data.page_width;
  const words = data.words.map((w) => ({ s: w.text, x: w.x * scale, y: w.y * scale, h: w.height * scale }));
  for (const tag of words.filter((w) => w.h > 54 && /^\d{3,5}$/.test(w.s))) {
    const left = tag.x > 300 ? 300 : 28;
    if (tag.x - left < 175 || tag.x - left > 214) continue;
    const cell = words.filter(
      (w) => w.x >= left && w.x < left + 265 && w.y >= tag.y - 112 && w.y < tag.y + 55,
    );
    if (cell.some((w) => /card|cupon|puncte|aplicație|cumpăr/i.test(w.s))) continue;
    const discounts = cell.filter(
      (w) => w.h > 32 && /^\d{1,2}%$/.test(w.s) && Math.abs(w.y - tag.y + 29) < 5,
    );
    const old = cell.filter(
      (w) => w.h >= 24 && w.h < 36 && /^\d{3,5}$/.test(w.s) && Math.abs(w.y - tag.y - 30) < 5,
    );
    if (old.length !== 1 || discounts.length !== 1) continue;
    const label = cell
      .filter((w) => w.h > 12 && w.h < 16 && w.x < left + 139 && w.y < tag.y)
      .sort((a, b) => Math.round(a.y - b.y) || a.x - b.x);
    if (!label.length) continue;
    const brand = label
      .filter((w) => w.h > 13.5)
      .map((w) => w.s)
      .join(" ");
    let name = label
      .filter((w) => w.h <= 13.5)
      .map((w) => w.s)
      .join(" ");
    const size = name.match(/\b(\d+(?:[.,]\d+)?\s*(?:KG|G|ML|L|BUC))$/i)?.[1];
    const kilo = cell.some((w) => w.s === "LEI/KG" && w.x > tag.x && w.y > tag.y);
    if (!!size === kilo) continue;
    if (size) name = name.slice(0, -size.length).trim();
    const offer = checked(c, {
      name,
      brand,
      page,
      size: size ?? "per kg",
      price: Number(tag.s) / 100,
      regular: Number(old[0].s) / 100,
      percent: Number(discounts[0].s.slice(0, -1)),
      from: window.validFrom,
      to: window.validTo,
    });
    if (offer) output.push(offer);
  }
  return output;
}

export async function auchanPrices(c: Catalog, signal: AbortSignal) {
  const urls = c.wordUrls!;
  const output: Verified[] = [];
  for (let i = 0; i < urls.length; i += 4) {
    const group = await Promise.all(
      urls.slice(i, i + 4).map(async (url, j) => {
        const asset = await load("Auchan", url, signal, 2_000_000);
        const data = pageSchema.parse(JSON.parse(asset.bytes.toString()));
        return auchanPage(c, data, i + j + 1);
      }),
    );
    output.push(...group.flat());
  }
  return { output, rejected: 0 };
}
