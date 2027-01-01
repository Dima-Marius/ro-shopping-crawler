import sharp from "sharp";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { load } from "./http";
import { iso, type Catalog } from "./manifest";
import { checked, fold, pack, type Price } from "./prices";
import { pages } from "./vision";

type Product = { name: string; size: string };
// Connected components on the yellow ink. The positions of the sale price,
// previous price and card legend below assume a 1500 px wide flyer.
function circles(b: Buffer, w: number, h: number): [number, number][] {
  const mask = new Uint8Array(w * h),
    q = new Int32Array(w * h),
    out: [number, number][] = [];
  for (let i = 0; i < mask.length; i++)
    if (b[3 * i] > 226 && b[3 * i + 1] > 175 && b[3 * i + 1] < 234 && b[3 * i + 2] < 65) mask[i] = 1;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0,
      k = 1;
    q[0] = i;
    mask[i] = 0;
    for (let j = 0; j < k; j++) {
      let v = q[j],
        x = v % w,
        y = Math.floor(v / w);
      x0 = Math.min(x, x0);
      x1 = Math.max(x, x1);
      y0 = Math.min(y, y0);
      y1 = Math.max(y, y1);
      for (let t of [v - 1, v + 1, v - w, v + w])
        if (mask[t]) {
          q[k++] = t;
          mask[t] = 0;
        }
    }
    if (
      x1 - x0 > 186 &&
      x1 - x0 < 210 &&
      y1 - y0 > 184 &&
      y1 - y0 < 210 &&
      k > 15000 &&
      x0 >= 0 &&
      y0 > 90 &&
      x1 + 50 < w &&
      y1 + 36 < h
    )
      out.push([x0 + 100, y0 + 100]);
  }
  return out;
}

export function pennyMatch(
  products: Product[],
  label: string,
  tag: string,
  old: string,
  discount: string,
  page: number,
): Price | undefined {
  const cents = tag.replace(/[,.\s]/g, "");
  if (!/^\d{3,5}$/.test(cents)) return;
  const price = Number(cents) / 100;
  const text = fold(label);
  const tokens = new Set(text.split(/[^a-z0-9]+/));
  const rates = [...text.matchAll(/(\d{1,4}[,.]\d\d)\s*(?:lei|tei|llei)\s*\/\s*(kg|l)\b/g)];
  const candidates: Price[] = [];
  for (const p of products) {
    const amount = pack(p.size);
    if (!amount || amount.pack_unit === "buc") continue;
    const unit = /^(g|kg)$/.test(amount.pack_unit) ? "kg" : "l";
    const qty = amount.pack_quantity / (/^(g|ml)$/.test(amount.pack_unit) ? 1000 : 1);
    const rate = rates.find(
      (m) => m[2] === unit && Math.abs(Number(m[1].replace(",", ".")) - price / qty) <= 0.0101,
    );
    if (!rate) continue;
    const words = fold(p.name)
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 4);
    const hits = words.filter((w) => tokens.has(w));
    if (!hits.length || (!hits.some((w) => w.length >= 6) && hits.length < 2)) continue;
    const previous = Number(old.replace(/[,. ]/g, "")) / 100;
    const pct = Number(discount);
    const verified =
      previous > price && pct > 0 && pct < 100 && Math.abs(100 * (1 - price / previous) - pct) <= 0.55;
    candidates.push({
      ...p,
      page,
      price,
      unitLei: Number(rate[1].replace(",", ".")),
      skipRecipe: true,
      ...(verified
        ? { regular: previous, percent: pct }
        : { regular: price, percent: 0, catalogPrice: true }),
    });
  }
  if (candidates.length === 1) return candidates[0];
}

async function parse(worker: Worker, image: Buffer, products: Product[], page: number) {
  const img = sharp(image).removeAlpha();
  const {
    data: b,
    info: { width: w, height: h },
  } = await img.clone().raw().toBuffer({ resolveWithObject: true });
  if (Math.abs(w - 1500) > 1) return [];
  const rows: Price[] = [];
  for (const [x, y] of circles(b, w, h).slice(0, 20)) {
    // PENNY Card templates print a black "PREȚ FĂRĂ CARD" line between
    // the two amounts. Exclude these even if the red badge is unreadable.
    let card = 0;
    for (let yy = y + 20; yy < y + 32; yy++)
      for (let xx = x - 62; xx < x + 62; xx++) {
        const p = 3 * (w * yy + xx);
        if (b[p] < 110 && b[p + 1] < 100) card++;
      }
    if (card > 20 || y < 495) continue;
    const digits = async (
      l: number,
      t: number,
      width: number,
      height: number,
      ink: (r: number, g: number, b: number) => boolean,
    ) => {
      const buf = Buffer.alloc(width * height, 255);
      let count = 0;
      for (let i = 0; i < buf.length; i++) {
        const p = 3 * ((y + t + Math.floor(i / width)) * w + x + l + (i % width));
        if (ink(b[p], b[p + 1], b[p + 2])) {
          buf[i] = 0;
          count++;
        }
      }
      if (count < 100) return "";
      const png = await sharp(buf, { raw: { width, height, channels: 1 } })
        .extend({ top: 12, bottom: 12, left: 12, right: 12, background: "white" })
        .png()
        .toBuffer();
      return (await worker.recognize(png)).data.text.trim();
    };
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_WORD,
      tessedit_char_whitelist: "0123456789,",
    });
    const tag = await digits(-86, -40, 172, 66, (r, g, b) => r > 147 && g < 95 && b < 100);
    const old = await digits(-46, 29, 92, 34, (r, g, b) => r < 110 && g < 100 && b < 100);
    const discount = await digits(46, 66, 60, 37, (r, g, b) => r > 185 && g > 180 && b > 165);
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, tessedit_char_whitelist: "" });
    const left = Math.max(x - 320, 0);
    const label = await img
      .clone()
      .extract({ left, top: y - 494, width: Math.min(w - left, 464), height: 211 })
      .greyscale()
      .png()
      .toBuffer();
    const row = pennyMatch(products, (await worker.recognize(label)).data.text, tag, old, discount, page);
    if (row) rows.push(row);
  }
  return rows;
}

export async function pennyImages(c: Catalog, signal: AbortSignal) {
  const rows = [...(c.prices ?? [])];
  const pdf = c.pdf ?? (await load("Penny", c.pdfUrl!, signal, 75000000)).bytes;
  const doc = await pages({ ...c, pdf }, signal, 1500);
  try {
    if (doc.total > 60) throw Error("Pliant prea lung");
    const worker = await createWorker("ron", 1, {
      langPath: require("@tesseract.js-data/ron").langPath,
      cacheMethod: "none",
    });
    try {
      await worker.setParameters({ user_defined_dpi: "150" });
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      const cover = await sharp(await doc.get(0))
        .removeAlpha()
        .extract({ left: 1235, top: 25, width: 245, height: 144 })
        .extractChannel(1)
        .negate()
        .resize(490)
        .png()
        .toBuffer();
      const dates = (await worker.recognize(cover)).data.text.match(/\d\d\.\d\d\.20\d\d/g);
      if (dates?.length !== 2 || iso(dates[0]) !== c.validFrom || iso(dates[1]) !== c.validTo)
        throw Error("Perioada imprimată diferă de pagina Penny");
      for (let i = 1; i < doc.total; i++) {
        signal.throwIfAborted();
        const found = await parse(worker, await doc.get(i), c.pennyProducts!, i + 1);
        for (const row of found)
          if (!rows.some((r) => r.name === row.name && r.size === row.size) && checked(c, row))
            rows.push(row);
      }
    } finally {
      await worker.terminate();
    }
  } finally {
    await doc.close();
  }
  return rows;
}
