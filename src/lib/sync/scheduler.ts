import { schedule } from "node-cron";
import { zone } from "../catalog";
import { tick } from ".";
const runtime = globalThis as typeof globalThis & { schedulerStarted?: boolean };
export function start() {
  if (runtime.schedulerStarted) return;
  schedule(
    "0 0,7 * * *",
    async () => {
      await tick();
    },
    { timezone: zone, noOverlap: true },
  );
  runtime.schedulerStarted = true;
}
