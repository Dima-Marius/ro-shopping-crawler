import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: [
    "better-sqlite3",
    "node-cron",
    "pdfjs-dist",
    "@napi-rs/canvas",
    "undici",
    "sharp",
    "tesseract.js",
    "@tesseract.js-data/ron",
  ],
};
export default config;
