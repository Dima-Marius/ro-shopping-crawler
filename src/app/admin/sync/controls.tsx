"use client";
import { useState, useTransition } from "react";
import { RefreshCw, CalendarDays, Settings2 } from "lucide-react";
import type { dashboard } from "@/lib/db";
import { Brand } from "@/components/common";
import { money, zone } from "@/lib/catalog";
import { quantity } from "@/lib/pricing";
import { sync, updateSource, reviewItem } from "./actions";
type Props = ReturnType<typeof dashboard>;
function timestamp(n: number) {
  return new Date(n).toLocaleString("ro-RO", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "short",
  });
}
function Source({ source }: { source: Props["info"][number] }) {
  const [msg, set] = useState("");
  const last = source.history[0];
  return (
    <section className="panel box source">
      <div className="flex items-center justify-between gap-2">
        <Brand store={source.store} />
        <span className={last?.status === "Eroare" ? "warning" : "green"}>{last?.status || "Neinițiat"}</span>
      </div>
      <p className="mt-4">
        Ultimul succes ·{" "}
        {source.success ? timestamp(source.success.time) + " (" + source.success.status + ")" : "—"}
      </p>
      {(source.observed > 0 || source.discounts > 0) && (
        <p>
          {source.discounts} oferte active · {source.observed} prețuri online observate azi
        </p>
      )}
      {source.windows.length
        ? source.windows.map((w) => (
            <p key={w.key}>
              <a className="link" href={w.url} target="_blank" rel="noreferrer">
                {w.title}
              </a>{" "}
              · {w.start && w.end ? w.start + " – " + w.end : "Perioadă necunoscută"}
              {w.simulated ? " · simulare" : ""}
            </p>
          ))
        : !source.observed && !source.discounts && <p>Fără catalog activ</p>}
      {last && (
        <p>
          {last.message.startsWith("Fără cheie")
            ? "0 produse importate · " + last.items + " simulate"
            : last.items + " produse importate"}{" "}
          · ~{last.cost.toFixed(4)} USD
        </p>
      )}
      <details>
        <summary>
          <Settings2 size={15} className="inline" /> Sursă catalog
        </summary>
        <form
          action={async (form) =>
            set(
              (await updateSource(source.store, String(form.get("url")).trim()))
                ? "Sursă salvată."
                : "Folosește un URL HTTPS de pe un domeniu permis.",
            )
          }
        >
          <input
            name="url"
            aria-label={"URL " + source.store}
            defaultValue={source.url}
            type="url"
            required
          />
          <button className="secondary">Salvează</button>
          <p role="status">{msg}</p>
        </form>
      </details>
      <details>
        <summary>Jurnal sincronizări ({source.history.length})</summary>
        {source.history.map((h) => (
          <div key={h.id} className="mt-3">
            <strong>
              {timestamp(h.time)} · {h.status}
            </strong>
            <p>
              {h.items} produse
              {h.message.startsWith("Fără cheie") ? " simulate" : ""} · ~{h.cost.toFixed(4)} USD
            </p>
            <p>{h.message}</p>
          </div>
        ))}
      </details>
    </section>
  );
}
export default function Controls({ info, review, vision, local }: Props) {
  const [pending, start] = useTransition();
  const [message, set] = useState("");
  return (
    <>
      <div className="heading">
        <div>
          <div className="eyebrow">Administrare</div>
          <h1>
            Sincronizare <em>cataloage</em>
          </h1>
          <p className="subtitle">
            București · Vision: {vision} · Programare {local ? "locală" : "externă"}
          </p>
        </div>
        <button
          className="primary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              set("");
              try {
                await sync();
                set("Verificare încheiată. Vezi rezultatele și jurnalele pe magazine.");
              } catch {
                set("Sincronizarea nu a fost finalizată. Verifică serverul.");
              }
            })
          }
        >
          <RefreshCw className={pending ? "animate-spin" : ""} size={18} />
          {pending ? "Se sincronizează…" : "Sincronizează acum"}
        </button>
      </div>
      <div className="schedule box mb-6">
        <h3 className="flex items-center gap-2 mb-2">
          <CalendarDays size={18} />
          Program săptămânal · 07:00
        </h3>
        <p>
          Luni — Lidl · Miercuri — Kaufland, Penny, Carrefour, Froo · Joi — Mega Image, Profi, Auchan. Zilnic
          — Freshful, Sezamo, Bringo (Carrefour Orhideea), Wolt (Profi Bd. Timișoara 101) și Auchan online.
          Arhivare zilnică la 00:00, ora României.
        </p>
        {vision === "dezactivat" && (
          <p className="mt-2">
            Importul folosește datele publice și textul din cataloage. Ofertele viitoare apar la data de
            început. Simulările nu se publică.
          </p>
        )}
        <div className="green mt-2" role="status">
          {message}
        </div>
      </div>
      <div className="sources items-start">
        {info.map((source) => (
          <Source key={source.store} source={source} />
        ))}
      </div>
      <section className="panel box mt-6">
        <h2>De verificat ({review.length})</h2>
        {!review.length && <p className="mt-2">Nu sunt oferte cu încredere sub 85% în așteptare.</p>}
        {review.map(({ data: o, confidence }) => (
          <div className="itemline flex-wrap" key={o.id}>
            <Brand store={o.store} />
            <span>
              {o.brand} {o.name} · {quantity(o, o.size)} · {money(o.price)} lei ·{" "}
              {Math.round(confidence * 100)}%
            </span>
            {o.source && (
              <a className="link" href={o.source.url} target="_blank" rel="noreferrer">
                Verifică pag. {o.source.page} ↗
              </a>
            )}
            <form action={reviewItem.bind(null, o.id, true)}>
              <button className="primary">Publică</button>
            </form>
            <form action={reviewItem.bind(null, o.id, false)}>
              <button className="secondary">Respinge</button>
            </form>
          </div>
        ))}
      </section>
    </>
  );
}
