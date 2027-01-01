import { shift } from "../catalog";
import { printedRange, type Catalog } from "./manifest";
import { load } from "./http";
import { checked, decimal, fold, pack, validWindow, type Verified } from "./prices";

export type Word = { s: string; x: number; y: number; h: number; w: number };
export type Page = { number: number; width: number; height: number; words: Word[] };

export function windowOnPage(c: Catalog, p: Page, facing?: Page): { from: string; to: string } | undefined {
  // Resolve short printed dates only inside the official interval, including New Year.
  if (!validWindow(c)) return;
  const dates = new Map<string, string>();
  for (let d = c.validFrom; d <= c.validTo; d = shift(d, 1)) dates.set(d.slice(8) + "." + d.slice(5, 7), d);
  const headers = p.words
    .filter((t) => t.y < p.height * 0.19 && t.h >= 9)
    .map((t) => t.s)
    .join(" ");
  const parts = headers.match(/\b\d{2}\.\d{2}\b/g) ?? [];
  if (!parts.length && facing) return windowOnPage(c, facing);
  if (!parts.length) return { from: c.validFrom, to: c.validTo };
  if (parts.length !== 2) return;
  const from = dates.get(parts[0]),
    to = dates.get(parts[1]);
  if (from && to && from <= to) return { from, to };
}

export function lidlPage(c: Catalog, p: Page, facing?: Page) {
  const output: Verified[] = [];
  const dates = windowOnPage(c, p, facing);
  if (!dates) return output;
  // Lidl prints the price in large type, below the description and percentage.
  // Require the small previous price, an explicit quantity and independent unit-price check.
  for (const tag of p.words.filter((t) => t.h >= 35 && /^\d+,\d\d$/.test(t.s))) {
    const near = p.words.filter(
      (t) =>
        t.x >= tag.x - 0.18 * tag.h &&
        t.x <= tag.x + tag.w + tag.h * 0.25 &&
        t.y >= tag.y - tag.h * 2.15 &&
        t.y <= tag.y + tag.h * 0.15,
    );
    if (near.some((t) => /plus|cupon|puncte|card|bucati la|activare/i.test(fold(t.s)))) continue;
    const discounts = near.filter((t) => /^-\d{1,2}%$/.test(t.s) && Math.abs(t.x - tag.x) < tag.h * 0.25);
    const regular = near.filter(
      (t) => t.h < tag.h * 0.45 && t.x > tag.x + tag.w * 0.45 && /^\d+,\d\d$/.test(t.s),
    );
    if (discounts.length !== 1 || regular.length !== 1) continue;
    const lines = near
      .filter((t) => Math.abs(t.x - tag.x) < tag.h * 0.23 && t.y < discounts[0].y && t.h < tag.h * 0.4)
      .sort((a, b) => a.y - b.y);
    const sizes = lines.filter((t) => pack(t.s));
    const unit = lines
      .map((t) => t.s.match(/^1\s*(?:kg|l)\s*=\s*(\d+,\d\d)\s*lei$/i))
      .filter((m) => m !== null);
    if (sizes.length !== 1 || unit.length > 1 || (!unit.length && !/^per /i.test(sizes[0].s))) continue;
    const label = lines.filter((t) => t !== sizes[0] && !t.s.includes("=")).map((t) => t.s);
    if (label.length === 1 && /^fructe de pădure$/i.test(label[0]) && /ml$/i.test(sizes[0].s)) continue;
    const brand = label.length > 1 && /^[A-ZĂÎÂȘȚ -]{2,}$/.test(label[0]) ? label.shift() : undefined;
    const offer = checked(c, {
      name: label.join(" "),
      brand,
      size: sizes[0].s,
      price: decimal(tag.s),
      regular: decimal(regular[0].s),
      percent: Number(discounts[0].s.slice(1, -1)),
      unitLei: unit.length ? decimal(unit[0][1]) : undefined,
      page: p.number,
      ...dates,
    });
    if (offer) output.push(offer);
  }
  return output;
}

export function kauflandPage(c: Catalog, p: Page) {
  const output: Verified[] = [];
  const header = p.words
    .filter((w) => w.y < 55)
    .map((w) => w.s)
    .join(" ");
  const dates = printedRange(header);
  if (!dates && /\d\d\.\d\d|valabile/i.test(header)) return output;
  // Some pages have their own week, extending past the cover end.
  if (
    dates &&
    (dates.validFrom < c.validFrom || dates.validFrom > c.validTo || dates.validTo > shift(c.validTo, 7))
  )
    return output;
  const source = dates ? { ...c, ...dates } : c;
  for (const tag of p.words.filter((w) => w.h >= 18 && /^\d+,\d\d$/.test(w.s))) {
    const h = tag.h;
    const near = p.words.filter(
      (w) => w.x >= tag.x - h && w.x < tag.x + tag.w + h * 0.5 && w.y > tag.y - 2.2 * h && w.y < tag.y,
    );
    const old = near.filter(
      (w) => /^\d+,\d\d$/.test(w.s) && Math.abs(w.y - tag.y + 0.87 * h) < 3 && w.h < h * 0.65,
    );
    const pct = near
      .filter((w) => Math.abs(w.y - tag.y + 1.66 * h) < 3 && w.h >= h)
      .sort((a, b) => a.x - b.x)
      .map((w) => w.s)
      .join("")
      .match(/^-(\d+)%$/);
    if (old.length !== 1 || !pct) continue;
    // Product text is a vertical stack either directly above or to the left.
    const sizes = p.words.filter(
      (w) =>
        w.h <= 11 &&
        (w.s === "kg" || pack(w.s)) &&
        ((w.x < tag.x - 32 && w.x >= tag.x - 125 && Math.abs(w.y - tag.y) < 11) ||
          (Math.abs(w.x - tag.x) < 24 && w.y > tag.y - 108 && w.y < tag.y - 45)),
    );
    if (sizes.length !== 1) continue;
    const size = sizes[0];
    const lines = p.words
      .filter(
        (w) => Math.abs(w.x - size.x) < 2 && w.y < size.y - 2 && w.y >= size.y - 57 && w.h >= 7.7 && w.h < 12,
      )
      .sort((a, b) => a.y - b.y);
    if (
      !lines.length ||
      size.y - lines.at(-1)!.y > 14 ||
      lines.some((w, i) => i && w.y - lines[i - 1].y > 14)
    )
      continue;
    const brand = lines
      .filter((w) => w.h >= 8.5 && w.h < 9.5)
      .map((w) => w.s)
      .join(" ");
    const name = lines
      .filter((w) => (w.h < 8.5 || w.h >= 9.5) && !/^calitatea /i.test(w.s))
      .map((w) => w.s)
      .join(" ");
    if (
      p.words.some(
        (w) =>
          /card|cupon|aplicație/i.test(w.s) &&
          w.y > tag.y - 120 &&
          w.y < tag.y + 25 &&
          Math.abs(w.x - tag.x) < 125,
      )
    )
      continue;
    const offer = checked(source, {
      name,
      brand,
      page: p.number,
      price: decimal(tag.s),
      regular: decimal(old[0].s),
      percent: Number(pct[1]),
      size: size.s === "kg" ? "per kg" : size.s,
    });
    if (offer) output.push(offer);
  }
  return output;
}

export function megaPage(c: Catalog, p: Page) {
  const output: Verified[] = [];
  const footer = p.words.find((w) => /valabile (în perioada|între)/i.test(w.s))?.s;
  const dates = footer && printedRange(footer);
  if (!dates) return output;
  // Only the standard, unrestricted price layout. The compact Connect
  // template carries a graphical loyalty badge absent from the text layer.
  for (const tag of p.words.filter((w) => w.h >= 36 && /^\d{1,3}$/.test(w.s))) {
    const cell = p.words.filter(
      (w) => w.x > tag.x - 32 && w.x < tag.x + 107 && w.y > tag.y - 106 && w.y < tag.y + 32,
    );
    if (cell.some((w) => /card|connect|al doilea|produse cumpărate|valabile între/i.test(w.s))) continue;
    const cents = cell.filter(
      (w) => /^\d\d$/.test(w.s) && Math.abs(w.x - tag.x - tag.w) < 4 && Math.abs(w.y - tag.y + 13) < 4,
    );
    const pct = cell.filter((w) => /^-\d+$/.test(w.s) && Math.abs(w.y - tag.y + 38) < 5);
    const old = cell.filter((w) => /^\d+,\d\d$/.test(w.s) && Math.abs(w.y - tag.y + 39) < 5);
    const unit = cell.map((w) => w.s.match(/^(\d+,\d\d) LEI\/(?:KG|L)$/)).filter((m) => m !== null);
    if (cents.length !== 1 || pct.length !== 1 || old.length !== 1 || unit.length !== 1) continue;
    let label = cell.filter((w) => w.h >= 8.5 && w.h < 10 && w.y < tag.y - 50).sort((a, b) => a.y - b.y);
    if (!label.length) {
      // On the side-label layout the product sits immediately to the left
      // of the price. Require the complete three-line stack and its unit rate.
      label = p.words
        .filter(
          (w) =>
            w.h >= 8.5 && w.h < 10 && Math.abs(tag.x - w.x - 90) < 4 && w.y > tag.y - 33 && w.y < tag.y - 5,
        )
        .sort((a, b) => a.y - b.y);
      if (label.length !== 3) continue;
    }
    if (
      label.length < 2 ||
      label.some(
        (w, i) => Math.abs(w.x - label[0].x) > 3 || (i > 0 && Math.abs(w.y - label[i - 1].y - 10) > 2),
      )
    )
      continue;
    const description = label.map((w) => w.s).join(" ");
    const split = description.match(/^(.+?)[,\s]+(\d+(?:[.,]\d+)?\s*(?:KG|G|ML|L))$/i);
    if (!split) continue;
    const offer = checked(c, {
      name: split[1],
      size: split[2],
      page: p.number,
      price: Number(tag.s + cents[0].s) / 100,
      regular: decimal(old[0].s),
      percent: -Number(pct[0].s),
      unitLei: decimal(unit[0][1]),
      from: dates.validFrom,
      to: dates.validTo,
    });
    if (offer) output.push(offer);
  }
  return output;
}

export async function readPrices(c: Catalog, signal: AbortSignal) {
  if (!c.pdfUrl || (c.format !== "mega" && !validWindow(c))) throw Error("PDF fără perioadă confirmată");
  const bytes =
    c.pdf ??
    (await load(c.store, c.pdfUrl, AbortSignal.any([signal, AbortSignal.timeout(90000)]), 160_000_000)).bytes;
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw Error("Fișierul nu este PDF");
  c.pdf = bytes;
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    useSystemFonts: true,
    maxImageSize: 24000000,
  });
  const output: Verified[] = [];
  try {
    const doc = await task.promise;
    if (doc.numPages > 100 || (c.pageImageUrls.length && c.pageImageUrls.length !== doc.numPages))
      throw Error("Număr de pagini PDF neconfirmat");
    let left: Page | undefined;
    for (let number = 1; number <= doc.numPages; number++) {
      signal.throwIfAborted();
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const words: Word[] = [];
      for (const t of (await page.getTextContent()).items) {
        if ("str" in t && t.str.trim())
          words.push({
            s: t.str.trim(),
            x: t.transform[4],
            y: height - t.transform[5],
            h: t.height,
            w: t.width,
          });
      }
      page.cleanup();
      // Some print PDFs draw the same label twice at identical coordinates.
      const unique = [...new Map(words.map((w) => [JSON.stringify(w), w])).values()];
      const data = { number, width, height, words: unique };
      // Interior Lidl spreads usually carry one date banner on the right page.
      if (c.format === "lidl" && number % 2 === 0 && number < doc.numPages) {
        left = data;
        continue;
      }
      if (left) {
        output.push(...lidlPage(c, left, data));
        left = undefined;
      }
      if (c.format === "mega" && number === 1) {
        const dates = printedRange(
          unique
            .filter((w) => w.y < 100)
            .map((w) => w.s)
            .join(" "),
        );
        if (!dates) throw Error("Mega Image · lipsește perioada de pe copertă");
        Object.assign(c, dates);
      }
      const reader = c.format === "mega" ? megaPage : c.format === "kaufland" ? kauflandPage : lidlPage;
      output.push(...reader(c, data));
    }
    for (const { data } of output) if (data.to > c.validTo) c.validTo = data.to;
    return { output, rejected: 0 };
  } finally {
    await task.destroy();
  }
}
