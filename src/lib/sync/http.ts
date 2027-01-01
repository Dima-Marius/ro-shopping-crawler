import { EnvHttpProxyAgent, fetch } from "undici";
import { type Store } from "../catalog";

const hosts: Record<Store, string[]> = {
  Lidl: ["leaflets.schwarz", "assets.schwarz", "lidl.ro", "lidlcdn.com"],
  Penny: ["penny.ro", "files.rewe.co.at", "kc-usercontent.com", "kontent.ai"],
  Profi: [
    "profi.ro",
    "player.flipsnack.com",
    "content-private.flipsnack.com",
    "d3u72tnj701eui.cloudfront.net",
  ],
  "Mega Image": ["mega-image.ro", "view.publitas.com"],
  Kaufland: ["kaufland.ro", "kaufland.com", "leaflets.schwarz"],
  Carrefour: ["carrefour.ro", "view.publitas.com"],
  Auchan: ["auchan.ro", "eu1.digital-catalogue.com"],
  Freshful: ["www.freshful.ro"],
  Sezamo: ["www.sezamo.ro"],
  Bringo: ["www.bringo.ro"],
  Froo: ["froo.ro"],
  Wolt: ["wolt.com"],
  "Auchan online": ["www.auchan.ro"],
};
// Never trust a catalog, embed or redirect to select an arbitrary network target.
export function allowed(store: Store, url: string) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      [
        ...hosts[store],
        ...(process.env.CATALOG_HOSTS || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ].some((h) => u.hostname === h || u.hostname.endsWith("." + h))
    );
  } catch {
    return false;
  }
}
const dispatcher = new EnvHttpProxyAgent();
export type Asset = { url: string; type: string; bytes: Buffer };
export type Load = (store: Store, url: string, signal: AbortSignal, max?: number) => Promise<Asset>;
export const load: Load = async (store, url, signal, max = 8_000_000) => {
  for (let redirect = 0; redirect < 5; redirect++) {
    if (!allowed(store, url)) throw Error("Domeniu nepermis pentru " + store);
    let response;
    for (let n = 0; n < 3; n++) {
      signal.throwIfAborted();
      try {
        response = await fetch(url, {
          signal,
          dispatcher,
          redirect: "manual",
          headers: { accept: "application/json, text/html, image/*, application/pdf, */*" },
        });
        if (response.status < 500) break;
        await response.body?.cancel();
        throw Error("HTTP " + response.status);
      } catch (e) {
        if (signal.aborted) throw Error("Timp de așteptare depășit · " + new URL(url).hostname);
        if (n === 2)
          throw e instanceof TypeError
            ? Error(
                "Conexiune eșuată · " +
                  new URL(url).hostname +
                  ". Verifică accesul la domeniu și adresa catalogului.",
              )
            : e;
        await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** n));
      }
    }
    if (!response) throw Error("Conexiune eșuată");
    if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
      await response.body?.cancel();
      url = new URL(response.headers.get("location")!, url).href;
      continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      const challenge =
        response.headers.get("cf-mitigated") === "challenge" ? " · verificare interactivă" : "";
      throw Error("HTTP " + response.status + " · " + new URL(url).hostname + challenge);
    }
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > max) throw Error("Fișier prea mare");
      chunks.push(Buffer.from(chunk));
    }
    return { url, type: response.headers.get("content-type") || "", bytes: Buffer.concat(chunks) };
  }
  throw Error("Prea multe redirecționări");
};
export async function postVision(
  url: string,
  headers: Record<string, string>,
  payload: unknown,
  signal: AbortSignal,
) {
  const res = await fetch(url, {
    dispatcher,
    signal,
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw Error("Vision · HTTP " + res.status);
  }
  return res.json();
}
