import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  serverExternalPackages: ["better-sqlite3", "node-cron", "pdfjs-dist", "@napi-rs/canvas", "undici", "sharp"],
};
export default config;
