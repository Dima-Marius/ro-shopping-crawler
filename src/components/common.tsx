"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Package,
  Wine,
  Cookie,
  SprayCan,
  Milk,
  Beef,
  Carrot,
  Wheat,
  Croissant,
  Radar,
  ChefHat,
  ShoppingBasket,
  MapPin,
  Settings,
  Check,
  Plus,
  Minus,
  X,
} from "lucide-react";
import {
  type Store,
  type Offer,
  stores,
  demoStores,
  categoryOf,
  ingredients,
  locations,
  shortDate,
} from "@/lib/catalog";
import type { Line } from "@/lib/pricing";

export function Brand({ store }: { store: Store }) {
  return (
    <span className="brand">
      <span className={"logo logo" + stores.indexOf(store)} aria-hidden>
        {store === "Kaufland" ? (
          <b>K</b>
        ) : store === "Mega Image" ? (
          <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
            <path d="M5 18l3-4-1-3 2-1 1-3-3-3 4 1 1-2 2 2 4-1-3 4 4 2-1 3-3-1 1 2-2 1 3 4h-4l-2-3-2 4H4z" />
            <path
              d="M6 17Q2 14 4 10Q6 6 3 5M10 15l-1-3m5-4 2 2"
              fill="none"
              stroke="#ffdd65"
              strokeWidth="1.5"
            />
          </svg>
        ) : store === "Carrefour" ? (
          <svg width="24" height="21" viewBox="0 0 30 25">
            <path fill="#ed202b" d="M1 12 11 3Q6 12 11 22Z" />
            <path
              fill="#0c4aa4"
              d="M13 3Q15 -2 19 2L30 12 19 23Q12 28 13 14Q16 20 20 16Q24 12 20 8Q16 5 13 10Z"
            />
          </svg>
        ) : store === "Auchan" ? (
          <svg width="23" height="23" viewBox="0 0 24 24">
            <path fill="#66af37" d="M1 7q9-2 11 4Q4 14 1 7" />
            <path fill="#e51034" d="m3 20 9-10q6-10 9-4l3 2-3 1-1 10-5-3-3 4H9l4-6-7 6z" />
            <circle cx="18" cy="7" r="1.4" fill="white" />
          </svg>
        ) : stores.indexOf(store) >= demoStores.length ? (
          store[0]
        ) : (
          store.toUpperCase()
        )}
      </span>
      {store}
    </span>
  );
}
export function PriceSource({ offer: o }: { offer: Offer }) {
  if (!o.source) return null;
  return (
    <a className="link text-xs block" href={o.source.url} target="_blank" rel="noreferrer">
      {locations[o.store] && locations[o.store] + " · "}
      {o.observed ? "Preț observat pe " + shortDate(o.from) : "Verifică oferta"} ↗
    </a>
  );
}
export function Product({ offer }: { offer: Offer }) {
  const [failed, setFailed] = useState(false);
  if (offer.imageUrl && !failed)
    return (
      <img
        className="product"
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        src={offer.imageUrl}
        onError={() => setFailed(true)}
      />
    );
  if (!offer.ingredient) {
    const category = categoryOf(offer);
    const Icon = {
      Carne: Beef,
      Lactate: Milk,
      "Legume & Fructe": Carrot,
      Cămară: Wheat,
      Brutărie: Croissant,
      Băuturi: Wine,
      Dulciuri: Cookie,
      "Casă & îngrijire": SprayCan,
      Altele: Package,
      Toate: Package,
    }[category];
    return (
      <span aria-hidden className="product category-art">
        <Icon size={42} strokeWidth={1.5} />
        {category}
      </span>
    );
  }
  return (
    <img alt="" className="product" src={"/images/item" + ingredients[offer.ingredient].image + ".webp"} />
  );
}
export type Entry = Line & { done: boolean };
type Cart = {
  list: Entry[];
  add: (items: Line[]) => void;
  change: (id: string, count?: number) => void;
  clear: () => void;
};
const ListContext = createContext<Cart | null>(null);
export const useList = () => useContext(ListContext)!;
const storage = "cosul:list:v1";
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [list, set] = useState<Entry[]>([]);
  const [notice, notify] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const load = () => {
      try {
        const data = JSON.parse(localStorage.getItem(storage) || "[]");
        if (Array.isArray(data))
          set(
            data.filter(
              (l) =>
                l?.offer &&
                Object.hasOwn(ingredients, l.offer.ingredient) &&
                stores.includes(l.offer.store) &&
                l.count > 0,
            ),
          );
      } catch {}
    };
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  function toast(text: string) {
    notify(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(""), 2400);
  }
  function save(next: Entry[]) {
    set(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      toast("Lista este disponibilă doar în această sesiune.");
    }
  }
  function add(lines: Line[]) {
    const next = [...list];
    for (const l of lines) {
      const i = next.findIndex((x) => x.offer.id === l.offer.id);
      if (i === -1) next.push({ ...l, done: false });
      else next[i] = { ...l, count: next[i].count + l.count, done: false };
    }
    toast(lines.length === 1 ? "Adăugat în listă" : "Produse adăugate în listă");
    save(next);
  }
  function change(id: string, count?: number) {
    save(
      list
        .map((l) => (l.offer.id !== id ? l : count === undefined ? { ...l, done: !l.done } : { ...l, count }))
        .filter((l) => l.count > 0),
    );
  }
  const count = list.reduce((n, l) => n + l.count, 0);
  return (
    <ListContext.Provider value={{ list, add, change, clear: () => save([]) }}>
      <header>
        <div className="wrap header-inner">
          <Link href="/" className="wordmark">
            <img width="42" height="42" src="/basket.svg" alt="" />
            <span>
              Coșul <strong>Inteligent</strong>
            </span>
          </Link>
          <nav>
            <Link href="/" aria-current={path === "/" ? "page" : undefined}>
              <Radar />
              Radar oferte
            </Link>
            <Link href="/retete" aria-current={path.startsWith("/retete") ? "page" : undefined}>
              <ChefHat />
              Rețete
            </Link>
            <Link className="mobile" href="/lista" aria-current={path === "/lista" ? "page" : undefined}>
              <ShoppingBasket />
              Lista mea ({count})
            </Link>
          </nav>
          <div className="actions">
            <span className="place">
              <MapPin size={17} />
              București
            </span>
            <Link
              className="settings"
              href="/admin/sync"
              aria-label="Administrare sincronizare"
              title="Administrare sincronizare"
            >
              <Settings size={20} />
            </Link>
            <Link className="primary desktop" href="/lista">
              <ShoppingBasket size={19} />
              Lista mea <b>{count}</b>
            </Link>
          </div>
        </div>
      </header>
      <main className="wrap">{children}</main>
      {notice && (
        <div className="toast" role="status">
          <Check size={18} />
          {notice}
          <Link href="/lista" onClick={() => notify("")}>
            Vezi lista
          </Link>
        </div>
      )}
    </ListContext.Provider>
  );
}
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="stepper">
      <button disabled={value <= min} aria-label="Scade" onClick={() => onChange(value - 1)}>
        <Minus size={16} />
      </button>
      <b>{value}</b>
      <button aria-label="Adaugă" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <Plus size={16} />
      </button>
    </div>
  );
}
export function Add({ offer }: { offer: Offer }) {
  const { list, add, change } = useList();
  const current = list.find((l) => l.offer.id === offer.id);
  return current ? (
    <Stepper value={current.count} onChange={(n) => change(offer.id, n)} />
  ) : (
    <button
      className="add"
      title="Adaugă în listă"
      aria-label={"Adaugă în listă " + offer.name}
      onClick={() => add([{ offer, count: 1 }])}
    >
      <Plus size={23} />
    </button>
  );
}
export function Drawer({ close, children }: { close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-label="Comparație prețuri"
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="drawer">
        <button className="round absolute right-6 top-6" aria-label="Închide" onClick={close}>
          <X size={20} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
