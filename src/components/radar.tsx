"use client";
import { useMemo, useState } from "react";
import { ArrowUpDown, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { Add, Brand, Product, Drawer, PriceSource } from "./common";
import { PageFrame, Masthead } from "./page-frame";
import { fold, offerTitle, searchText, weeklySelection } from "@/lib/weekly-selection";
import {
  ingredients,
  categoryOf,
  comparable,
  range,
  discount,
  categories,
  stores,
  shortDate,
  startOfWeek,
  shift,
  money,
  type Store,
  type Offer,
} from "@/lib/catalog";
import { quantity, unitPrice, priceUnit } from "@/lib/pricing";

const sorts = [
  "Selecția săptămânii",
  "Reducere maximă",
  "Preț crescător",
  "Preț minim / kg, L, buc",
  "Expiră curând",
];
const sections = ["Toate", "Legume & Fructe", "Lactate", "Carne", "Cămară"] as const;
type Category = (typeof categories)[number];
function categoryLabel(c: Category) {
  return c === "Legume & Fructe" ? "Fructe și legume" : c === "Lactate" ? "Lactate și ouă" : c;
}
const byPrice = (a: Offer, b: Offer) => unitPrice(a) - unitPrice(b);
function Rate({ o }: { o: Offer }) {
  return (
    <>
      {money(unitPrice(o))} lei/{priceUnit(o)}
    </>
  );
}
function Compare({ data, o, close }: { data: Offer[]; o: Offer; close: () => void }) {
  const items = data.filter((x) => comparable(o, x)).sort(byPrice);
  const best = items[0];
  return (
    <Drawer close={close} label="Comparație prețuri">
      <div className="eyebrow">{items.length > 1 ? "Compară prețuri" : "Detalii produs"}</div>
      <div className="compare-top">
        <Product offer={o} />
        <h2>{o.ingredient ? ingredients[o.ingredient].name : o.name}</h2>
        <p>
          Prețuri în lei/
          {priceUnit(o)}
        </p>
      </div>
      {items.map((x) => (
        <div key={x.id} className={"compare-row " + (items.length > 1 && x === best ? "best" : "")}>
          <div className="grow">
            <Brand store={x.store} />
            {items.length > 1 && x === best && <small>Cel mai bun preț</small>}
            <p>
              {offerTitle(x)} · {quantity(x, x.size)}
            </p>
            {!x.observed && (
              <p>
                {range(x.from, x.to)}
                {x.price === x.regular ? " · Preț de catalog" : ""}
              </p>
            )}
            {x.observed ? (
              <PriceSource offer={x} />
            ) : (
              x.source && (
                <a className="link text-xs" href={x.source.url} target="_blank" rel="noreferrer">
                  Verifică sursa · pag. {x.source.page} ↗
                </a>
              )
            )}
          </div>
          <div className="shrink-0 text-right">
            <strong>{money(x.price)} lei</strong>
            <p>
              <Rate o={x} />
            </p>
          </div>
          <Add offer={x} />
        </div>
      ))}
    </Drawer>
  );
}
function Deal({ o, show }: { o: Offer; show: () => void }) {
  const title = offerTitle(o);
  return (
    <article className="deal">
      <div className="photo">
        <Product offer={o} />
        {o.price < o.regular ? (
          <span className="sale">−{discount(o)}%</span>
        ) : (
          <span className="fixed-price">{o.observed ? "Online" : "Preț de catalog"}</span>
        )}
      </div>
      <div className="store-line">
        <Brand store={o.store} />
        <small>{o.observed ? "Observat azi" : "până pe " + shortDate(o.to) + "."}</small>
      </div>
      <h2>
        <button
          className="details"
          onClick={show}
          title={title}
          aria-label={"Compară " + title + " la " + o.store}
        >
          <span>{title}</span>
        </button>
      </h2>
      <p>
        {quantity(o, o.size)}
        {unitPrice(o) !== o.price && (
          <>
            {" "}
            · <Rate o={o} />
          </>
        )}
      </p>
      <div className="price-row">
        <div className="price">
          <strong>{money(o.price)}</strong> lei
          {o.price < o.regular && <del>{money(o.regular)}</del>}
        </div>
        <Add offer={o} />
      </div>
    </article>
  );
}

type Mode = "weekly" | "deals" | "all";
function period(day: string) {
  const start = startOfWeek(day),
    end = shift(start, 6);
  const format = (d: string) =>
    new Date(d).toLocaleDateString("ro-RO", { day: "numeric", month: "long", timeZone: "UTC" });
  return (
    (start.slice(0, 7) === end.slice(0, 7) ? Number(start.slice(-2)) : format(start)) + " – " + format(end)
  );
}

export default function Radar({ data: all, day, demo }: { data: Offer[]; day: string; demo: boolean }) {
  const initialMode = all.length > 0 && all.every((o) => o.observed) ? "all" : "weekly";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [category, choose] = useState<Category>("Toate");
  const [shops, select] = useState<Store[]>([]);
  const [sort, order] = useState(0);
  const [query, search] = useState("");
  const [selected, show] = useState<Offer>();
  const [filters, open] = useState(false);
  const [limit, more] = useState(24);
  const observedDeals = useMemo(() => all.filter((o) => o.observed && o.price < o.regular).length, [all]);
  const data = useMemo(
    () => all.filter((o) => !o.observed || mode === "all" || (mode === "deals" && o.price < o.regular)),
    [all, mode],
  );
  const available = useMemo(() => stores.filter((s) => data.some((o) => o.store === s)), [data]);
  const term = fold(query.trim());
  const list = useMemo(() => {
    const filtered = data.filter(
      (o) =>
        (category === "Toate" || categoryOf(o) === category) &&
        (!shops.length || shops.includes(o.store)) &&
        (!term || searchText(o).includes(term)),
    );
    switch (sort) {
      case 1:
        return filtered.sort((a, b) => discount(b) - discount(a));
      case 2:
        return filtered.sort((a, b) => a.price - b.price);
      case 3:
        return filtered.sort(byPrice);
      case 4:
        return filtered.sort((a, b) => a.to.localeCompare(b.to));
      default:
        return weeklySelection(filtered);
    }
  }, [category, data, shops, sort, term]);
  function reset() {
    choose("Toate");
    search("");
    select([]);
    order(0);
    setMode(initialMode);
    more(24);
  }
  const shopCount = useMemo(() => new Set(list.map((o) => o.store)).size, [list]);
  const changed = !!(category !== "Toate" || shops.length || term || sort || mode !== initialMode);
  const other = !sections.some((c) => c === category);
  const changeMode = (m: Mode) => {
    setMode(m);
    select([]);
    more(24);
  };
  return (
    <PageFrame
      search={{
        query,
        placeholder: "Caută produse sau magazine",
        onChange: (q) => {
          search(q);
          more(24);
        },
      }}
    >
      <Masthead
        title={initialMode === "all" ? "Prețurile" : "Ofertele"}
        emphasis={initialMode === "all" ? "de azi" : "săptămânii"}
        issue={(demo ? "Demo · " : "") + period(day)}
      />
      <div className="tools">
        <div className="tabs">
          {sections.map((c) => (
            <button
              key={c}
              aria-pressed={category === c}
              onClick={() => {
                choose(c);
                more(24);
              }}
            >
              {categoryLabel(c)}
            </button>
          ))}
        </div>
        <label className={"sel category" + (other ? " active" : "")}>
          <span className="large-cat">{other ? categoryLabel(category) : "Alte categorii"}</span>
          <span className="small-cat">{categoryLabel(category)}</span>
          <ChevronDown size={16} />
          <select
            aria-label="Categorii"
            value={category}
            onChange={(e) => {
              choose(e.target.value as Category);
              more(24);
            }}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </label>
        <button
          className={"sel filter" + (shops.length || mode !== "weekly" ? " active" : "")}
          onClick={() => open(true)}
          aria-haspopup="dialog"
        >
          <SlidersHorizontal size={17} />
          {shops.length ? "Magazine (" + shops.length + ")" : "Magazine"}
          <ChevronDown size={16} />
        </button>
        <label className={"sel sort" + (sort ? " active" : "")}>
          <ArrowUpDown size={17} />
          Sortare
          <ChevronDown size={16} />
          <select
            aria-label="Sortează ofertele"
            value={sort}
            onChange={(e) => {
              order(+e.target.value);
              more(24);
            }}
          >
            {sorts.map((s, i) => (
              <option value={i} key={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(changed || mode !== "weekly") && (
        <div className="summary">
          <span role="status">
            {list.length} rezultate{sort > 0 && " · " + sorts[sort]}
            {mode !== "weekly" &&
              (mode === "deals"
                ? " · Inclusiv reduceri online observate azi"
                : " · Inclusiv prețuri online observate azi")}
          </span>
          {changed && (
            <button className="link" onClick={reset}>
              Resetează filtrele <X size={15} />
            </button>
          )}
        </div>
      )}
      <div className="deals">
        {list.slice(0, limit).map((o) => (
          <Deal key={o.id} o={o} show={() => show(o)} />
        ))}
      </div>
      {!list.length ? (
        <section className="empty">
          <img alt="" width="90" height="84" src="/early-bird.svg" />
          <h2>Nu am găsit oferte</h2>
          <p>Încearcă alt produs sau elimină câteva filtre.</p>
          <button className="secondary" onClick={reset}>
            Vezi toate ofertele
          </button>
        </section>
      ) : (
        <div className="more">
          {list.length > limit && (
            <button className="secondary" onClick={() => more(limit + 24)}>
              Mai multe oferte <ChevronDown size={18} />
            </button>
          )}
          <p>
            {Math.min(limit, list.length)} din {list.length} {mode === "weekly" ? "oferte" : "prețuri"} ·{" "}
            {shopCount} {shopCount === 1 ? "magazin" : "magazine"}
          </p>
        </div>
      )}
      {selected && <Compare data={data} o={selected} close={() => show(undefined)} />}
      {filters && (
        <Drawer close={() => open(false)} label="Magazine și prețuri">
          <div className="eyebrow">București</div>
          <h2>Magazine și prețuri</h2>
          <fieldset className="shops">
            <legend>Selectează unul sau mai multe magazine</legend>
            <button className="link" onClick={() => select([])} aria-pressed={!shops.length}>
              Toate magazinele
            </button>
            {available.map((store) => (
              <label key={store}>
                <input
                  type="checkbox"
                  checked={shops.includes(store)}
                  onChange={() => {
                    more(24);
                    select(shops.includes(store) ? shops.filter((s) => s !== store) : [...shops, store]);
                  }}
                />
                <Brand store={store} />
              </label>
            ))}
          </fieldset>
          {all.some((o) => o.observed) && (
            <fieldset className="modes">
              <legend>Ce prețuri afișăm?</legend>
              <label>
                <input
                  type="radio"
                  name="mode"
                  checked={mode === "weekly"}
                  onChange={() => changeMode("weekly")}
                />
                Doar oferte cu perioadă confirmată
              </label>
              {observedDeals > 0 && (
                <label>
                  <input
                    type="radio"
                    name="mode"
                    checked={mode === "deals"}
                    onChange={() => changeMode("deals")}
                  />
                  Și reducerile online de azi ({observedDeals})
                </label>
              )}
              <label>
                <input type="radio" name="mode" checked={mode === "all"} onChange={() => changeMode("all")} />
                Și toate prețurile online de azi
              </label>
              <p>
                Prețurile observate azi nu au o perioadă confirmată. Schimbarea opțiunii resetează magazinele.
              </p>
            </fieldset>
          )}
          <div className="apply">
            <button className="primary" onClick={() => open(false)}>
              Vezi rezultatele ({list.length})
            </button>
          </div>
        </Drawer>
      )}
    </PageFrame>
  );
}
