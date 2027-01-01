import sharp from "sharp";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { load } from "./http";
import { fold, type Price } from "./prices";
import type { Catalog } from "./manifest";

const compact = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");

// The OCR supplies spatial relationships only. Require every value in the
// publication's own text, including an unambiguous crossed-out price.
export function reconcile(
  text: string,
  page: number,
  tag: string,
  discount: string,
  label: string,
): Price | undefined {
  const digits = tag.replace(/\s/g, "");
  const pct = discount.trim().match(/^-?(\d{1,2})%$/)?.[1];
  if (!/^\d{3,5}$/.test(digits) || !pct || !text.includes("-" + pct + "%")) return;
  const cents = Number(digits),
    percent = Number(pct);
  const values = new Set<number>();
  for (const m of text.matchAll(/(?:^|\n)(\d{1,3})(?:\s*LEI\s*| )?(\d\d)(?=\s+LEI\b|\n|$)/gi))
    values.add(Number(m[1] + m[2]));
  if (!values.has(cents)) return;
  // Flyer percentages are truncated or rounded to a whole percent.
  const old = [...values].filter(
    (v) => v > cents && 100 * (1 - cents / v) - percent >= -0.51 && 100 * (1 - cents / v) - percent < 1.01,
  );
  if (old.length !== 1) return;
  const lines = label
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const source = text
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const names: string[] = [];
  let size = "";
  for (const line of lines) {
    const amount = fold(line).match(/^(per )?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|buc|9)(?:\b|,)/);
    if (amount) {
      size = (amount[1] ?? "") + amount[2] + " " + (amount[3] === "9" ? "g" : amount[3]);
      break;
    }
    if (/^(?:per )?\d/i.test(line)) return;
    const matches = source.filter((s) => compact(s) === compact(line) && /\p{L}{2}/u.test(s));
    if (!matches.length) return;
    names.push(matches[0]);
  }
  const name = names.join(" ");
  if (
    !size ||
    !source.some((s) => compact(s.split(", ")[0]) === compact(size)) ||
    name.length < 4 ||
    !name.match(/^\p{Lu}/u) ||
    /[,/:]$|exemplu|combinație|preț|ofertă/i.test(name)
  )
    return;
  return {
    name,
    size,
    price: cents / 100,
    regular: old[0] / 100,
    percent,
    page,
  };
}

type Box = { left: number; right: number; top: number; bottom: number };
// The large horizontal red shelf tags have solid top and bottom edges.
// Vertical tags, differently coloured promotions and uncertain crops are skipped.
function boxes(rgb: Buffer, width: number, height: number) {
  const found: Box[] = [];
  const red = (i: number) => rgb[i] > 100 && rgb[i + 1] < 80 && rgb[i + 2] < 110 && rgb[i] - rgb[i + 1] > 85;
  for (let y = 85; y < height; y++)
    for (let x = 0; x < width; x++) {
      const left = x;
      while (x < width && red((y * width + x) * 3)) x++;
      if (left < 3 || x - left < 195 || x - left > 350) continue;
      const previous = found.find(
        (r) => Math.abs(left - r.left) < 5 && Math.abs(x - r.right) < 5 && y - r.bottom < 95,
      );
      if (previous) previous.bottom = y;
      else found.push({ left, right: x, top: y, bottom: y });
    }
  return found
    .filter(({ top, bottom }) => bottom - top > 85 && bottom - top < 123 && height - bottom > 70)
    .slice(0, 20);
}

async function cards(worker: Worker, bytes: Buffer, text: string, page: number) {
  const img = sharp(bytes, { limitInputPixels: 8_000_000 }).removeAlpha().toColourspace("srgb");
  const {
    data: rgb,
    info: { width, height },
  } = await img.clone().raw().toBuffer({ resolveWithObject: true });
  const rows: Price[] = [];
  for (const { left, right, top, bottom } of boxes(rgb, width, height)) {
    const h = bottom - top,
      w = right - left;
    const white = (x: number) => {
      for (let y = top + 14; y < bottom - 9; y++) if (rgb[3 * (y * width + x) + 1] > 180) return true;
      return false;
    };
    // Place the smaller cents on the same baseline as the whole lei,
    // leaving out the LEI caption and the old (struck-through) price.
    let cut = right - 47,
      start = left + Math.round(w * 0.44);
    while (cut > right - 65 && white(cut)) cut--;
    while (start < left + w * 0.53 && white(start)) start++;
    const crop = (left: number, top: number, width: number, height: number) =>
      img.clone().extract({ left, top, width, height });
    const number = (region: ReturnType<typeof crop>) =>
      region.extractChannel(1).negate().resize(null, 68).png().toBuffer();
    const lei = await number(crop(start, top + 16, cut - start, h - 28));
    const bani = await number(crop(cut, bottom - 51, right - cut - 6, 40));
    const price = await sharp({
      create: { width: 300, height: 95, channels: 3, background: "white" },
    })
      .composite([
        { input: lei, left: 6, top: 14 },
        {
          input: bani,
          left: Math.round(((cut - start) * 68) / (h - 28)) + 9,
          top: 14,
        },
      ])
      .png()
      .toBuffer();
    const read = async (buffer: Buffer) => (await worker.recognize(buffer)).data.text;
    const percent = await read(
      await crop(left, top - 82, 144, 68)
        .greyscale()
        .threshold(100)
        .png()
        .toBuffer(),
    );
    if (!/^-?\d{1,2}%$/.test(percent.trim())) continue;
    const tag = await read(price);
    const label = await read(
      await crop(left - 2, bottom + 4, Math.min(390, width - left), Math.min(149, height - bottom - 4))
        .greyscale()
        .threshold(145)
        .png()
        .toBuffer(),
    );
    const row = reconcile(text, page, tag, percent, label);
    if (row) rows.push(row);
  }
  return rows;
}

export async function recover(c: Catalog, signal: AbortSignal) {
  const rows = [...(c.prices ?? [])];
  if (!c.printedPages?.length) return rows;
  const worker = await createWorker("ron", 1, {
    langPath: require("@tesseract.js-data/ron").langPath,
    cacheMethod: "none",
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      user_defined_dpi: "150",
    });
    for (const { page, text } of c.printedPages) {
      signal.throwIfAborted();
      try {
        const { bytes } = await load("Carrefour", c.pageImageUrls[page - 1], signal);
        for (const row of await cards(worker, bytes, text, page)) {
          if (
            !rows.some(
              (r) =>
                r.page === page &&
                compact(r.name) === compact(row.name) &&
                compact(r.size) === compact(row.size),
            )
          )
            rows.push(row);
        }
      } catch (e) {
        c.warning = "Carrefour · pagina " + page + " · " + String(e).slice(0, 120);
        if (signal.aborted || String(e).includes("429")) break;
      }
    }
  } finally {
    await worker.terminate();
  }
  return rows;
}
