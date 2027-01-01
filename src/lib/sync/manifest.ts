import { createHash } from "node:crypto";
import { today, type Store } from "../catalog";

export type Catalog = {
  store: Store;
  catalogId: string;
  warning?: string;
  title: string;
  validFrom: string;
  validTo: string;
  sourceUrl: string;
  contentHash: string;
  pageImageUrls: string[];
  pdfUrl?: string;
  pdf?: Buffer;
  labels: string[];
  format?: "lidl" | "kaufland" | "mega" | "structured" | "auchan" | "online";
  prices?: import("./prices").Price[];
  observations?: import("./prices").Observation[];
  pennyProducts?: { name: string; size: string }[];
  printedPages?: { page: number; text: string }[];
  wordUrls?: string[];
};
export interface CatalogFetcher {
  liveOnly?: boolean;
  discover(url: string, signal: AbortSignal): Promise<Catalog[]>;
}
export function sha(data: string | Buffer) {
  return createHash("sha256").update(data).digest("hex");
}
export function iso(value: unknown) {
  if (!value) return "";
  if (typeof value === "number") return today(new Date(value < 1e12 ? value * 1000 : value));
  const s = String(value);
  const m = s.match(/^(\d{2})[./-](\d{2})[./-](\d{4})/);
  const d = m ? m[3] + "-" + m[2] + "-" + m[1] : s.slice(0, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
    !Number.isFinite(Date.parse(d)) ||
    new Date(d).toISOString().slice(0, 10) !== d
  )
    return "";
  return d;
}
// In a Romanian range such as 28.12 – 03.01.2027, the year belongs to the end.
export function printedRange(text: string) {
  const m = text.match(
    /\b(\d\d)\.(\d\d)(?:\.(20\d\d))?[\s–—-]+(?:[a-zăâîșț]+,?\s+)?(\d\d)\.(\d\d)\.(20\d\d)\b/iu,
  );
  if (!m) return;
  const year = m[3] ?? String(Number(m[6]) - Number(m[2] > m[5]));
  const validFrom = iso(year + "-" + m[2] + "-" + m[1]),
    validTo = iso(m[6] + "-" + m[5] + "-" + m[4]);
  if (
    validFrom &&
    validTo &&
    validFrom <= validTo &&
    Date.parse(validTo) - Date.parse(validFrom) <= 45 * 86400000
  )
    return { validFrom, validTo };
}
