import { type Id } from "./catalog";
import { priceUnit } from "./pricing";
export const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const decimal = (s: string) => Number(s.replace(",", "."));

// Only map named variants. A deal for red onions, for example, cannot price yellow onions.
const rules: [Id, RegExp][] = [
  ["piept_de_pui", /\bpiept (?:de )?pui\b/],
  ["pulpe_de_pui", /\bpulpe (?:superioare |inferioare |intregi )?(?:de )?pui\b/],
  ["carne_tocata", /\bcarne tocata (?:de )?vita\b/],
  ["iaurt_grecesc", /\biaurt (?:cu specific |stil )?grecesc\b.*\b10\s*%/],
  ["lapte_3_5", /\blapte\b.*\b3[,.]5\s*%/],
  ["oua_M", /\boua\b.*\bm\b/],
  ["branza_telemea", /\btelemea (?:maturata )?(?:din lapte |de )?(?:de )?vaca\b/],
  ["unt_82", /\bunt\b.*\b82\s*%/],
  ["rosii", /\brosii (?:(?:cherry|cocktail|strabena) )?(?:pe |cu |la )?ciorchine\b/],
  ["castraveti", /\bcastraveti cornichon\b/],
  ["cartofi", /\bcartofi albi\b/],
  ["ceapa", /\bceapa galbena\b/],
  ["usturoi", /^(?:eco )?usturoi(?: proaspat| solo| vrac| romania| curatat ambalat)?$/],
  ["broccoli", /^(?:eco )?broc{1,2}oli(?: proaspat)?(?: \d+\s*g)?$/],
  ["ardei", /\bardei gras\b/],
  ["banane", /^(?:bio )?banane(?: bio)?$/],
  ["orez_basmati", /\borez basmati\b/],
  ["paste_penne", /\bpenne rigate\b/],
  ["ulei_floarea_soarelui", /\bulei (?:rafinat )?(?:de |din )?floarea[ -]soarelui\b/],
  ["paine_integrala", /\bpaine (?:eco )?(?:integrala|din grau integral)\b/],
  ["conserva_ton", /\bton\b.*\bin suc propriu\b/],
  ["fasole_rosie", /\bfasole rosie\b/],
  ["avocado", /\bavocado hass\b/],
  ["ovaz", /\bfulgi (?:fini )?de ovaz\b/],
  ["smantana", /\bsmantana\b.*\b20\s*%/],
];
export function identify(name: string) {
  const s = fold(name);
  if (
    /\b(?:kefir|chefir|sana|capra|oaie|miel|chiftele|gratar|salam|granola|salbatic|cu ciocolata|cu busuioc|cu piper|lupini|cu ierburi|dulci.acrisori|saramura de castraveti)\b/.test(
      s,
    )
  )
    return;
  if (s.includes("fulgi") && /\b(?:paine|faina|musli|cu banane|cu mere)\b/.test(s)) return;
  if (/\bcastraveti\b/.test(s) && /\b(?:saramura|borcan|muratur\w*|acrit\w*)\b/.test(s)) return;
  if (
    /\b(?:sunca|salam|pastrama|crenvursti|parizer|rulada|sandvis|sandwich|carnati|crocant\w*|burger\w*|pateu?|nuggets|preparat|amestec|piure|mix|pulbere|pudra|fulgi de cartofi|fasole rosie uscata|lapte condensat|tocata din piept|cu piept|cu ardei|cu fasole|cu fulgi|cu orez|cu ceapa|cu iaurt|cu ulei|cu carne|in ulei|m\s*[-/]\s*l|s\s*[-/]\s*m)\b/.test(
      s,
    )
  )
    return;
  if (
    /\b(?:porc|amestec|marinat\w*|afumat\w*|pane|snitel|aroma|sos|supa|crema|murati|otet|congelat\w*|chips\w*|desert|biscuiti|prajitur\w*|cu unt|cu smantana|cu lapte|cu telemea|lapte batut|lapte praf)\b/.test(
      s,
    )
  )
    return;
  const matches = rules.filter(([, rule]) => rule.test(s));
  if (matches.length === 1) return matches[0][0];
}
export function onlineId(name: string, unit?: string) {
  const id = identify(name);
  if (!id || (unit && fold(unit) !== priceUnit(id).toLowerCase())) return;
  const s = fold(name);
  if (
    /\b(?:gaini? ouatoare|jumari|verdeata|prajiti|deshidratat\w*|vegan\w*|tartinabil\w*|conservati|muratur\w*|umplut\w*|murate|muschi\w*|copt[i]?|feliat\w* de pui|baton\w*|croissant|paste cu|ghee|pentru gatit|de baut|orez cu|cu fructe|si legume|concentrat|pesto|cereale cu)\b/.test(
      s,
    )
  )
    return;
  if (id === "ulei_floarea_soarelui" && /\b(?:ton|sardine|midii|macrou|cu|masline)\b/.test(s)) return;
  if (id === "lapte_3_5" && /\b(?:fara lactoza|lapte condensat|iaurt|cacao|bautura)\b/.test(s)) return;
  if (id === "fasole_rosie" && /\b(?:ajutor de bucatar|uscata|condiment\w*|salata)\b/.test(s)) return;
  if (id === "ovaz" && /ovaz.*\bcu (?!zipper)/.test(s)) return;
  if (id === "oua_M" && /\b(?:xl|l|s)\s*[-/]\s*m\b|\bm\s*[-/]\s*(?:xl|s|l)\b/.test(s)) return;
  return id;
}
