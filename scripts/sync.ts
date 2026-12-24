import { stores, type Store } from "../src/lib/catalog";
import { dashboard, feed } from "../src/lib/db";
import { syncAll } from "../src/lib/sync";
import { printCoverage } from "./coverage";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((name) => !stores.includes(name as Store)))
    throw Error("Magazin necunoscut. Opțiuni: " + stores.join(", "));
  const selected = stores.filter((s) => !args.length || args.includes(s));
  const results = await syncAll(selected);
  const { data, day } = feed({ allowDemo: false });
  const { info } = dashboard();
  const all = feed({ allowDemo: false, includeObserved: true }).data;
  console.log("Sincronizare SQLite ·", day);
  for (const { store, status } of results) {
    const count = data.filter((o) => o.store === store && o.demo === false && o.source?.url).length;
    console.log(
      store,
      "·",
      status,
      "·",
      count,
      "reduceri active în baza locală ·",
      info.find((s) => s.store === store)?.history[0]?.message ?? "",
    );
    if (!count || !["OK", "Neschimbat"].includes(status)) process.exitCode = 1;
  }
  printCoverage(all, day);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
