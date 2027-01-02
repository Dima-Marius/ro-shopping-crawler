"use client";
import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin, Search, Settings, ShoppingBag } from "lucide-react";
import { useList } from "./common";

type SearchProps = { query: string; placeholder: string; onChange: (q: string) => void };

function Find({ query, placeholder, onChange }: SearchProps) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focus(e: KeyboardEvent) {
      if (
        e.key !== "/" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        document.querySelector("dialog[open]") ||
        document.activeElement?.matches("input, textarea, select")
      )
        return;
      e.preventDefault();
      input.current?.focus();
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  return (
    <label className="search">
      <Search size={19} aria-hidden />
      <input
        aria-keyshortcuts="/"
        aria-label={placeholder}
        placeholder={placeholder}
        ref={input}
        type="search"
        value={query}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function PageFrame({ children, search }: { children: ReactNode; search?: SearchProps }) {
  const path = usePathname();
  const { list } = useList();
  const count = list.reduce((n, l) => n + l.count, 0);
  return (
    <>
      <header>
        <div className="wrap masthead">
          <Link href="/" className="wordmark">
            <img width="58" height="54" src="/early-bird.svg" alt="" />
            <span lang="en">
              Early Bird<small>Catch the best deals.</small>
            </span>
          </Link>
          <nav aria-label="Navigare">
            <Link href="/" aria-current={path === "/" ? "page" : undefined}>
              Oferte
            </Link>
            <Link href="/retete" aria-current={path.startsWith("/retete") ? "page" : undefined}>
              Rețete
            </Link>
          </nav>
          {search && <Find {...search} />}
          <Link
            className="primary basket"
            href="/lista"
            aria-current={path === "/lista" ? "page" : undefined}
          >
            <ShoppingBag size={19} aria-hidden />
            <span>Lista mea</span>
            <b>{count}</b>
          </Link>
        </div>
      </header>
      <main className="wrap">{children}</main>
      <footer className="wrap">
        <span>
          <MapPin size={16} /> București
        </span>
        <span>Prețuri în lei · Imagini cu titlu ilustrativ</span>
        <Link href="/admin/sync">
          <Settings size={16} /> Administrare sincronizare
        </Link>
      </footer>
    </>
  );
}

export function Masthead({ issue, title, emphasis }: { issue: string; title: string; emphasis: string }) {
  return (
    <div className="spread">
      <img alt="" className="cut" width="250" height="175" src="/tomatoes.svg" />
      <div>
        <div className="issue">{issue}</div>
        <h1>
          {title}{" "}
          <em>
            {emphasis}
            <svg viewBox="0 0 310 16" preserveAspectRatio="none" aria-hidden="true">
              <path fill="currentColor" d="M1 13C44 1 198-5 301 8L309 12Q151 2 28 14L3 15Z" />
            </svg>
          </em>
        </h1>
      </div>
      <img alt="" className="cut" width="250" height="175" src="/carrots.svg" />
    </div>
  );
}
