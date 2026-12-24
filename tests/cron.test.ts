import { expect, vi, it, afterEach } from "vitest";
import { GET } from "../src/app/api/cron/sync-catalogs/route";
vi.mock(import("../src/lib/sync"), async (original) => ({
  ...(await original()),
  syncAll: vi.fn(async () => []),
  tick: vi.fn(async () => ({ archived: 0, results: [] })),
}));
afterEach(() => vi.unstubAllEnvs());
it("fails closed without configuration and requires exact Bearer credentials", async () => {
  const invoke = (token: string) =>
    GET(
      new Request("https://example.test/api/cron/sync-catalogs", {
        headers: { authorization: "Bearer " + token },
      }),
    );
  vi.stubEnv("CRON_SECRET", "");
  expect((await invoke("")).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "test-only");
  expect((await invoke("bad-token")).status).toBe(401);
  expect((await invoke("test-only")).status).toBe(200);
});
