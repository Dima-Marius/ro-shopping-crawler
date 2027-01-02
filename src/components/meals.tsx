"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Flame,
  Dumbbell,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  ShoppingBasket,
  Store,
  Route,
} from "lucide-react";
import { Brand, Stepper, useList, PriceSource } from "./common";
import { PageFrame, Masthead } from "./page-frame";
import { fold } from "@/lib/weekly-selection";
import { recipes, scaled, type Recipe } from "@/lib/recipes";
import { ingredients, money, type Id, type Offer } from "@/lib/catalog";
import { optimize, quantity, type Basket } from "@/lib/pricing";

function Stats({ r }: { r: Recipe }) {
  return (
    <div className="subtitle stats">
      <Clock />
      {r.minutes} min
      <i />
      <Flame />
      {r.kcal} kcal
      <i />
      <Dumbbell />
      {r.protein} g proteine
    </div>
  );
}
const tags = ["Toate", "Sub 15 lei/porție", "Bogate în proteine", "În 20 de minute", "Buget"];
export function Meals({
  prices: all,
  discounts,
  demo,
}: {
  prices: (number | null)[];
  discounts?: (number | null)[];
  demo: boolean;
}) {
  const [only, setOnly] = useState(false);
  const [query, search] = useState("");
  const prices = only && discounts ? discounts : all;
  const [tag, filter] = useState(0);
  const visible = recipes.filter((r, i) => {
    const price = prices[i] ?? Infinity;
    return (
      fold(r.title).includes(fold(query.trim())) &&
      [true, price < 1500, r.protein >= 30, r.minutes <= 20, price <= 1000][tag]
    );
  });
  return (
    <PageFrame search={{ query, placeholder: "Caută o rețetă", onChange: search }}>
      <Masthead issue="Cartea de bucate" title="Ce gătim" emphasis="azi?" />
      <div className="tools recipe-filters">
        <div className="tabs">
          {tags.map((t, i) => (
            <button key={t} aria-pressed={i === tag} onClick={() => filter(i)}>
              {t}
            </button>
          ))}
        </div>
        <label className="sel tag-select">
          {tags[tag]}
          <ChevronDown size={16} />
          <select aria-label="Filtrează rețetele" value={tag} onChange={(e) => filter(+e.target.value)}>
            {tags.map((t, i) => (
              <option key={t} value={i}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {discounts && (
          <label className="price-mode">
            <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Doar oferte
            cu perioadă confirmată
          </label>
        )}
      </div>
      <p className="meal-note">
        Prețuri {demo ? "demo " : ""}pentru 2 porții, cu pachete întregi din cel mult 2 magazine. Livrarea și
        comanda minimă nu sunt incluse. {discounts && !only && "Includem și prețurile online observate azi."}
      </p>
      <div className="meals">
        {visible.map((r) => (
          <Link className="meal" key={r.slug} href={"/retete/" + r.slug + (only ? "?reduceri=1" : "")}>
            <img alt="" src={"/images/meal" + r.image + ".webp"} />
            <div>
              <h3>{r.title}</h3>
              <Stats r={r} />
              <div className="meal-link">
                {prices[r.image] === null ? "Vezi ingredientele" : money(prices[r.image]!) + " lei / porție"}
                <ChevronRight size={19} />
              </div>
            </div>
          </Link>
        ))}
      </div>
      {!visible.length && (
        <div className="empty panel">
          <p>Nicio rețetă nu se încadrează în acest filtru.</p>
          <button
            className="link"
            onClick={() => {
              filter(0);
              search("");
            }}
          >
            Toate rețetele
          </button>
        </div>
      )}
    </PageFrame>
  );
}
function Pick({
  basket,
  n,
  split = false,
  children,
}: {
  basket?: Basket;
  n: number;
  split?: boolean;
  children?: React.ReactNode;
}) {
  const { add } = useList();
  const router = useRouter();
  return (
    <section className="panel box pick">
      <h3 className="flex gap-2 items-center">
        {split ? <Route /> : <Store />}
        {split ? "Preț minim · max. 2 magazine" : "Un singur magazin"}
      </h3>
      {basket ? (
        <>
          <div className="mt-4">
            <h2 className="green">{money(basket.total)} lei</h2>
            <p>{money(basket.total / n)} lei / porție</p>
          </div>
          {basket.shops.map((store) => (
            <div key={store} className="mt-5">
              <Brand store={store} />
              {basket.lines
                .filter((l) => l.offer.store === store)
                .map(({ offer: o, count }) => (
                  <div key={o.id} className="itemline">
                    <div>
                      {o.name}
                      <p>
                        {o.brand} {count} × {quantity(o, o.size)} · {money(o.price)} lei/pachet
                      </p>
                      <PriceSource offer={o} />
                    </div>
                    <b>{money(o.price * count)} lei</b>
                  </div>
                ))}
            </div>
          ))}
        </>
      ) : (
        <p className="my-4">Nu există oferte pentru toate ingredientele în această combinație.</p>
      )}
      {children}
      {basket && (
        <button
          className="primary"
          onClick={() => {
            add(basket.lines);
            router.push("/lista");
          }}
        >
          <ShoppingBasket size={18} />
          Adaugă în lista mea
        </button>
      )}
    </section>
  );
}
export function Calculator({
  r,
  data,
  demo,
  discountsOnly,
}: {
  r: Recipe;
  data: Offer[];
  demo: boolean;
  discountsOnly: boolean;
}) {
  const [only, setOnly] = useState(discountsOnly);
  const [n, setN] = useState(2),
    [owned, setOwned] = useState<string[]>([]);
  const { ranking, single, split, savings, worthTrip } = optimize(
    scaled(r, n, owned),
    only ? data.filter((o) => !o.observed) : data,
  );
  return (
    <PageFrame>
      <Link href="/retete" className="link flex items-center gap-1 my-5">
        <ArrowLeft size={16} />
        Toate rețetele
      </Link>
      <div className="recipe-top">
        <img alt="" src={"/images/meal" + r.image + ".webp"} />
        <div>
          <div className="eyebrow">Cartea de bucate</div>
          <h1>{r.title}</h1>
          <Stats r={r} />
          <p className="mt-2">Valori nutritive estimative per porție</p>
        </div>
      </div>
      <div className="planner">
        <section className="panel box ingredients">
          <div className="flex justify-between items-center">
            <h3>Porții</h3>
            <Stepper value={n} min={1} max={6} onChange={setN} />
          </div>
          <h3 className="mt-6">Ingrediente</h3>
          <p className="my-2">Bifează ce ai deja acasă ca să scoți produsul din coș.</p>
          {Object.entries(r.needs).map(([key, q]) => {
            const id = key as Id;
            return (
              <label className="itemline" key={id}>
                <input
                  type="checkbox"
                  checked={owned.includes(id)}
                  onChange={(e) =>
                    setOwned(e.target.checked ? [...owned, id] : owned.filter((x) => x !== id))
                  }
                />
                <span className="grow">{ingredients[id].name}</span>
                <b>{quantity(id, n * q)}</b>
              </label>
            );
          })}
          <p className="mt-4">Sarea, condimentele și apa sunt considerate provizii de bază.</p>
        </section>
        <div>
          <div className="mb-4">
            <h2>Unde cumperi mai ieftin?</h2>
            <p className="mt-1">
              Prețuri {demo ? "demo " : ""}pentru pachete întregi · estimarea exclude livrarea și valoarea
              minimă a comenzii
            </p>
            {data.some((o) => o.observed) && (
              <label className="price-mode">
                <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> Doar
                oferte cu perioadă confirmată
              </label>
            )}
          </div>
          {owned.length === Object.keys(r.needs).length ? (
            <section className="empty panel">
              <h2>Ai deja totul acasă!</h2>
              <p>Total de cumpărat · 0,00 lei</p>
            </section>
          ) : (
            <div className="strategies">
              <Pick basket={single} n={n}>
                <details>
                  <summary>Clasament · {ranking.length} magazine și canale</summary>
                  {ranking.map((b, i) => (
                    <div className="itemline" key={i}>
                      <Brand store={b.shops[0]} />
                      <span>
                        {b.missing.length ? "Lipsesc " + b.missing.length : money(b.total) + " lei"}
                      </span>
                    </div>
                  ))}
                </details>
              </Pick>
              <Pick basket={split} n={n} split>
                {savings !== null && (
                  <div className="saving">
                    {savings > 0
                      ? "Economisești " + money(savings) + " lei. "
                      : "Un magazin este suficient. "}
                    {!worthTrip && "Sub 5 lei, drumul în plus nu merită."}
                  </div>
                )}
              </Pick>
            </div>
          )}
        </div>
      </div>
      <section className="instructions">
        <h2>Mod de preparare</h2>
        <ol className="steps">
          {r.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </PageFrame>
  );
}
