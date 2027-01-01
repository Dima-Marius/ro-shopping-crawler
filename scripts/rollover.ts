import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import { archive, db, feed, offers, catalogs } from "../src/lib/db";
import { today } from "../src/lib/catalog";
import { syncStore } from "../src/lib/sync";
import { load } from "../src/lib/sync/http";
import { official } from "../src/lib/sync/retailers";

// Real archived releases, fake local date only. No application DB or paid fallback.
const hub = "https://revista.mega-image.ro/";
const store = "Mega Image";
const dir = mkdtempSync(join(tmpdir(), "cosul-rollover-"));
const file = join(dir, "replay.sqlite");
process.env.DB_FILE = file;
delete process.env.OPENAI_API_KEY;
delete process.env.GEMINI_API_KEY;

function at(time: string) {
  mock.timers.setTime(Date.parse(time));
}
function expectFeed(price?: number) {
  const all = feed({ allowDemo: false }).data;
  for (const item of all)
    assert.ok(
      item.from <= today() && today() <= item.to && item.source?.url && item.source.page > 0 && !item.demo,
    );
  // Follow the three original reference offers among the full catalog.
  const items = all.filter(
    (o) =>
      /BONDUELLE FASOLE ROȘIE, BOABE|OLYMPUS IAURT CU SPECIFIC GRECESC, 10% GRĂSIME|PRÉSIDENT TELEMEA DE VACĂ/i.test(
        o.name,
      ) && [879, 2069, 1679].includes(o.price),
  );
  assert.deepEqual(
    items.map((o) => o.price),
    price ? [price] : [],
  );
  for (const item of items) assert.ok(item.source?.url && item.source.page > 0 && !item.demo);
  console.log(
    today(),
    items.map((o) => o.name + " · " + o.price + " bani").join(", ") || "fără reduceri active",
  );
}
async function replay(issue: number) {
  const url = hub + "rev-nr-" + issue + "-2026_e-comm/";
  // Only pin the hub's redirect. Follow the actual publication, PDF and any
  // overlapping previous issue with the production reader and host checks.
  const reader = official(store, hub, (s, u, signal, max) => load(s, u === hub ? url : u, signal, max))!;
  const status = await syncStore(store, reader);
  console.log(url, status);
  return status;
}
async function run() {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-16T21:59:59Z") });
  assert.equal(await replay(49), "OK");
  expectFeed(879);
  at("2026-12-16T22:00:00Z");
  assert.ok(archive() >= 1);
  expectFeed();
  assert.equal(await replay(50), "OK");
  expectFeed(2069);
  at("2026-12-24T05:00:00Z");
  assert.ok(["OK", "Programat"].includes(await replay(51)));
  const count = db().select().from(offers).all().length;
  assert.ok(count > 3);
  expectFeed(2069);
  assert.equal(await replay(51), "Neschimbat");
  assert.equal(db().select().from(catalogs).all().length, 3);
  assert.equal(db().select().from(offers).all().length, count);
  at("2026-12-27T21:59:59Z");
  expectFeed(2069);
  at("2026-12-27T22:00:00Z");
  assert.ok(archive() >= 1);
  expectFeed(1679);
  at("2027-01-03T21:59:59Z");
  expectFeed(1679);
  at("2027-01-03T22:00:00Z");
  assert.ok(archive() >= 1);
  expectFeed();
}
run()
  .finally(() => {
    mock.timers.reset();
    db().$client.close();
    unlinkSync(file);
    rmdirSync(dir);
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
