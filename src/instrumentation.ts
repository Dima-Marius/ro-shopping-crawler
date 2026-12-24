export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.LOCAL_CRON !== "0" &&
    !process.env.VERCEL &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { start } = await import("./lib/sync/scheduler");
    start();
  }
}
