"use client";
import { useState, useEffect, useRef } from "react";
import {
  LayoutGrid,
  Milk,
  Wine,
  Cookie,
  SprayCan,
  Package,
  Carrot,
  Beef,
  Wheat,
  Croissant,
  CalendarDays,
  Search,
  ArrowDownWideNarrow,
  ChevronDown,
  X,
  Check,
  ChartNoAxesColumn,
  Store as Shop,
  Clock3,
  ArrowUpRight,
} from "lucide-react";
import { Add, Brand, Product, Drawer, PriceSource } from "./common";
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
import { winners, quantity, unitPrice, priceUnit } from "@/lib/pricing";

const icons = [LayoutGrid, Beef, Milk, Carrot, Wheat, Croissant, Wine, Cookie, SprayCan, Package];
const sorts = ["Reducere maximă", "Preț minim / kg, L, buc", "Expiră curând"];
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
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
    <Drawer close={close}>
      <h2 className="flex items-center gap-2">
        <ChartNoAxesColumn />
        Compară prețuri
      </h2>
      <div className="compare-top">
        <Product offer={o} />
        <h2>{o.ingredient ? ingredients[o.ingredient].name : o.name}</h2>
        <p>
          {new Set(items.map((x) => x.store)).size} magazine · Prețuri în lei/
          {priceUnit(o)}
        </p>
      </div>
      {items.map((x) => (
        <div key={x.id} className={"compare-row " + (x === best ? "best" : "")}>
          <div className="grow">
            <Brand store={x.store} />
            {x === best && <small>Cel mai bun preț</small>}
            <p>
              {x.brand} {x.name} · {quantity(x, x.size)}
            </p>
            {!x.observed && <p>Până pe {shortDate(x.to)}</p>}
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
export default function Radar({ data: all, day, demo }: { data: Offer[]; day: string; demo: boolean }) {
  const [include, setInclude] = useState(all.every((o) => o.observed));
  const [dailyDeals, showDailyDeals] = useState(false);
  const data = include ? all : all.filter((o) => !o.observed || (dailyDeals && o.price < o.regular));
  const observedDeals = all.filter((o) => o.observed && o.price < o.regular).length;
  const [category, choose] = useState(0),
    [shops, select] = useState<Store[]>([]),
    [sort, order] = useState(0);
  const [query, search] = useState(""),
    [selected, show] = useState<Offer>(),
    [limit, more] = useState(24);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focus(e: KeyboardEvent) {
      if (e.key === "/" && !selected && document.activeElement !== input.current) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, [selected]);
  const term = fold(query.trim());
  const list = data.filter(
    (o) =>
      (!category || categoryOf(o) === categories[category]) &&
      (!shops.length || shops.includes(o.store)) &&
      fold([o.name, o.brand, o.store, o.ingredient ? ingredients[o.ingredient].name : ""].join(" ")).includes(
        term,
      ),
  );
  list.sort(
    [
      (a: Offer, b: Offer) => discount(b) - discount(a),
      byPrice,
      (a: Offer, b: Offer) => a.to.localeCompare(b.to),
    ][sort],
  );
  function reset() {
    choose(0);
    search("");
    select([]);
    order(0);
  }
  const start = startOfWeek(day),
    end = shift(start, 6),
    shopCount = new Set(data.map((o) => o.store)).size;
  return (
    <>
      <div className="heading">
        <div>
          <h1>Radarul săptămânii</h1>
          <div className="subtitle">
            <CalendarDays size={16} />
            {start.slice(0, 4) === end.slice(0, 4)
              ? range(start, end)
              : shortDate(start) + " " + start.slice(0, 4) + " – " + shortDate(end)}{" "}
            {end.slice(0, 4)}
            <i />
            {data.length} {data.length >= 20 ? "de " : ""}
            {include ? "prețuri" : data.length === 1 ? "ofertă" : "oferte"}
            {demo ? " demo" : ""} · {shopCount} {shopCount === 1 ? "magazin" : "magazine"}
          </div>
          {observedDeals > 0 && (
            <label className="price-mode">
              <input
                type="checkbox"
                checked={dailyDeals || include}
                disabled={include}
                onChange={(e) => {
                  showDailyDeals(e.target.checked);
                  select([]);
                }}
              />
              Include și reducerile observate azi ({observedDeals}), fără perioadă confirmată
            </label>
          )}
          {all.some((o) => o.observed) && (
            <label className="price-mode">
              <input
                type="checkbox"
                checked={include}
                onChange={(e) => {
                  setInclude(e.target.checked);
                  select([]);
                }}
              />
              Include toate prețurile online observate azi
            </label>
          )}
        </div>
        <div className="search">
          <Search size={20} />
          <input
            aria-label="Caută produse"
            type="text"
            placeholder="Caută produse sau magazine..."
            ref={input}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {query ? (
            <button aria-label="Șterge căutarea" onClick={() => search("")}>
              <X size={18} />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
      </div>
      <div className="highlights">
        {winners(data).map((o, i) => {
          if (!o) return null;
          const Icon = icons[i + 1];
          return (
            <button key={o.id} className={"hero hero" + i} onClick={() => show(o)}>
              <img alt="" src={"/images/hero" + i + ".webp"} />
              <span className="kicker">
                <Icon size={16} />
                Top {categories[i + 1]}
              </span>
              <h2>{o.ingredient ? ingredients[o.ingredient].name : o.name}</h2>
              <div className="rate">
                <strong>{money(unitPrice(o))}</strong> lei/{priceUnit(o)}
              </div>
              <div className="flex items-center gap-3">
                <Brand store={o.store} />
                {o.price < o.regular && <span className="discount">-{discount(o)}%</span>}
              </div>
              <span className="hero-link">
                <ArrowUpRight size={17} />
              </span>
            </button>
          );
        })}
      </div>
      <div className="tabs-row">
        <div className="tabs">
          {categories.map((name, i) => {
            const Icon = icons[i];
            return (
              <button key={name} onClick={() => choose(i)} aria-pressed={i === category}>
                <Icon size={18} />
                {name}
              </button>
            );
          })}
        </div>
        <label className="sort">
          <ArrowDownWideNarrow size={18} />
          {sorts[sort]}
          <ChevronDown size={16} />
          <select aria-label="Sortează ofertele" value={sort} onChange={(e) => order(+e.target.value)}>
            {sorts.map((s, i) => (
              <option value={i} key={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="shops">
        <button aria-pressed={!shops.length} onClick={() => select([])}>
          <Shop size={16} />
          Toate magazinele
        </button>
        {stores
          .filter((store) => data.some((o) => o.store === store))
          .map((store) => (
            <button
              key={store}
              aria-pressed={shops.includes(store)}
              onClick={() =>
                select(shops.includes(store) ? shops.filter((x) => x !== store) : [...shops, store])
              }
            >
              <Brand store={store} />
              {shops.includes(store) && <Check size={14} />}
            </button>
          ))}
      </div>
      {(category > 0 || shops.length > 0 || query) && (
        <div className="flex justify-between mb-4">
          <p aria-live="polite">{list.length} rezultate</p>
          <button className="link" onClick={reset}>
            Resetează filtrele
          </button>
        </div>
      )}
      <div className="deals">
        {list.slice(0, limit).map((o) => (
          <article className="deal panel" key={o.id}>
            <button
              className="main-hit"
              onClick={() => show(o)}
              aria-label={"Compară " + o.name + " la " + o.store}
            />
            <div className="flex justify-between items-center">
              <Brand store={o.store} />
              {o.price === o.regular ? (
                <small>{o.observed ? "Online" : "Preț de catalog"}</small>
              ) : (
                <span className="discount">-{discount(o)}%</span>
              )}
            </div>
            <Product offer={o} />
            <h3>
              {o.brand && !fold(o.name).startsWith(fold(o.brand)) ? o.brand + " " : ""}
              {o.name}
            </h3>
            <p>
              {quantity(o, o.size)} <span className="mx-1">·</span> <Rate o={o} />
            </p>
            <div className="price-row">
              <div>
                <strong>
                  {money(o.price)} <span>lei</span>
                </strong>{" "}
                {o.price < o.regular && <del>{money(o.regular)} lei</del>}
              </div>
              <Add offer={o} />
            </div>
            <div className="expiry">
              <Clock3 size={14} />
              {o.observed ? "Observat pe " + shortDate(o.from) : range(o.from, o.to)}
              <span className="ml-auto flex gap-1 items-center">
                <ChartNoAxesColumn size={15} />
                Compară
              </span>
            </div>
          </article>
        ))}
      </div>
      {!list.length && (
        <div className="empty panel">
          <Search />
          <h2>Nu am găsit oferte</h2>
          <p>Încearcă alt produs sau elimină câteva filtre.</p>
          <button className="secondary" onClick={reset}>
            Vezi toate ofertele
          </button>
        </div>
      )}
      {list.length > limit && (
        <button className="secondary mx-auto mt-7" onClick={() => more(limit + 24)}>
          Mai multe oferte <ChevronDown size={18} />
        </button>
      )}
      {selected && <Compare data={data} o={selected} close={() => show(undefined)} />}
    </>
  );
}
