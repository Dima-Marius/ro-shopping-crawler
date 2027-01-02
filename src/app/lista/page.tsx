"use client";
import { useState } from "react";
import { PageFrame } from "@/components/page-frame";
import Link from "next/link";
import { Copy, Trash2 } from "lucide-react";
import { Brand, Product, Stepper, useList, PriceSource, type Entry } from "@/components/common";
import { locations, money, stores, active, today } from "@/lib/catalog";
import { quantity } from "@/lib/pricing";
const total = (list: Entry[]) => money(list.reduce((t, l) => t + l.offer.price * l.count, 0)) + " lei";
export default function List() {
  const { list, change, clear } = useList();
  const [copied, set] = useState(false),
    [manual, fallback] = useState("");
  const groups = stores
    .map((store) => ({ store, items: list.filter((l) => l.offer.store === store) }))
    .filter((g) => g.items.length);
  const day = today();
  const isDemo = list.some((l) => l.offer.demo);
  async function copy() {
    const text = [
      "*Lista mea de cumpărături*" + (isDemo ? " (include prețuri demo)" : ""),
      ...groups.flatMap(({ store, items }) => [
        "",
        "*" + store + (locations[store] ? " · " + locations[store] : "") + " · " + total(items) + "*",
        ...items.map(
          ({ offer: o, count, done }) =>
            (done ? "✓ " : "☐ ") +
            o.name +
            " " +
            o.brand +
            " · " +
            count +
            " × " +
            quantity(o, o.size) +
            " · " +
            money(o.price * count) +
            " lei" +
            (o.observed ? " (preț online din " + o.from + ")" : "") +
            (!active(o, day) ? " (expirat)" : ""),
        ),
      ]),
      "",
      "Total estimat: " + total(list),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      set(true);
      setTimeout(() => set(false), 2500);
    } catch {
      fallback(text);
    }
  }
  return (
    <PageFrame>
      <div className="list">
        <div className="heading">
          <div>
            <div className="eyebrow">Cumpărături</div>
            <h1>
              Lista <em>mea</em>
            </h1>
            {!!list.length && (
              <p className="mt-2">
                {list.filter((l) => l.done).length} din {list.length} produse bifate{" "}
                {isDemo ? "· Include prețuri demo" : ""}
              </p>
            )}
          </div>
          {!!list.length && (
            <button className="primary" onClick={copy}>
              <Copy size={17} />
              {copied ? "Lista a fost copiată" : "Copiază pentru WhatsApp"}
            </button>
          )}
        </div>
        {manual && (
          <textarea
            className="panel p-4 w-full h-40 mb-4"
            aria-label="Copiază manual"
            readOnly
            onFocus={(e) => e.target.select()}
            value={manual}
          />
        )}
        {!list.length ? (
          <section className="empty panel">
            <img alt="" width="108" height="100" src="/early-bird.svg" />
            <h2>Lista ta este goală</h2>
            <p>Adaugă oferte sau ingredientele unei rețete.</p>
            <Link className="primary" href="/">
              Vezi ofertele
            </Link>
          </section>
        ) : (
          <>
            {groups.map(({ store, items }) => (
              <section className="store-group" key={store}>
                <div className="flex justify-between mb-3">
                  <Brand store={store} />
                  <strong>{total(items)}</strong>
                </div>
                {items.map(({ offer: o, count, done }) => (
                  <div className="itemline" key={o.id}>
                    <input type="checkbox" aria-label={o.name} checked={done} onChange={() => change(o.id)} />
                    <Product offer={o} />
                    <div className="grow">
                      <span className={done ? "line-through" : ""}>{o.name}</span>
                      <p>
                        {o.brand} {quantity(o, o.size)} · {money(o.price)} lei
                      </p>
                      <PriceSource offer={o} />
                      {!active(o, day) && (
                        <small>{o.observed ? "Reverifică prețul" : "Ofertă expirată"}</small>
                      )}
                    </div>
                    <Stepper value={count} onChange={(n) => change(o.id, n)} />
                    <b>{money(o.price * count)} lei</b>
                    <button aria-label={"Șterge " + o.name} onClick={() => change(o.id, 0)}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                ))}
              </section>
            ))}
            <div className="list-total">
              <button
                className="link"
                onClick={() => {
                  if (confirm("Ștergi toate produsele din listă?")) clear();
                }}
              >
                Golește lista
              </button>
              <h2>Total estimat · {total(list)}</h2>
            </div>
          </>
        )}
      </div>
    </PageFrame>
  );
}
