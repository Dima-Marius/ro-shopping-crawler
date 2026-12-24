import type { Needs } from "./pricing";
export type Recipe = {
  slug: string;
  title: string;
  minutes: number;
  kcal: number;
  protein: number;
  needs: Needs;
  steps: string[];
  image: number;
};
// Quantities per serving, in grams, millilitres or pieces.
function meal(
  slug: string,
  title: string,
  minutes: number,
  kcal: number,
  protein: number,
  needs: Needs,
  ...steps: string[]
) {
  return { slug, title, minutes, kcal, protein, needs, steps };
}
export const recipes: Recipe[] = [
  meal(
    "pui-cu-orez",
    "Piept de pui cu orez și broccoli",
    30,
    555,
    48,
    { piept_de_pui: 180, orez_basmati: 80, broccoli: 150, ulei_floarea_soarelui: 10, usturoi: 5 },
    "Clătește orezul și fierbe-l conform instrucțiunilor de pe ambalaj.",
    "Separă broccoli în buchețele și gătește-l la abur 5 minute.",
    "Taie puiul în fâșii. Rumenește-l în ulei până este gătit complet, apoi adaugă usturoiul mărunțit. Servește alături de orez și broccoli.",
  ),
  meal(
    "paste-bolognese",
    "Paste Bolognese de buget",
    35,
    610,
    35,
    { paste_penne: 100, carne_tocata: 120, rosii: 180, ceapa: 50, usturoi: 5 },
    "Rumenește carnea într-o tigaie, sfărâmând-o cu lingura. Adaugă ceapa și usturoiul tocate.",
    "Pune roșiile rase și lasă sosul să scadă 20 de minute, până când carnea este bine gătită.",
    "Fierbe pastele al dente, scurge-le și amestecă-le cu sosul.",
  ),
  meal(
    "ciorba-radauteana",
    "Ciorbă rădăuțeană",
    50,
    375,
    37,
    { piept_de_pui: 130, ceapa: 60, ardei: 50, usturoi: 8, smantana: 70, oua_M: 1 },
    "Fierbe puiul cu ceapa și ardeiul în 450 ml de apă per porție. Îndepărtează spuma și fierbe până când puiul este bine pătruns.",
    "Scoate carnea, desfă-o în fâșii și pasează legumele în supă. Pune carnea la loc.",
    "Bate gălbenușul cu smântâna și usturoiul pisat. Adaugă treptat supă fierbinte, apoi toarnă în oală și încălzește la foc mic până la 71°C, fără clocot. Acrește după gust.",
  ),
  meal(
    "bol-proteic",
    "Bol proteic cu iaurt, ovăz și banane",
    5,
    545,
    22,
    { iaurt_grecesc: 250, ovaz: 45, banane: 110 },
    "Amestecă ovăzul cu iaurtul și lasă-l câteva minute să se înmoaie.",
    "Adaugă banana feliată. Presară scorțișoară după gust.",
  ),
  meal(
    "shakshuka",
    "Shakshuka rapidă",
    20,
    330,
    17,
    { oua_M: 2, rosii: 250, ardei: 100, ceapa: 40, ulei_floarea_soarelui: 10 },
    "Încinge uleiul, apoi călește ceapa și ardeiul tăiate cubulețe.",
    "Adaugă roșiile date pe răzătoare și fierbe sosul 7 minute.",
    "Fă adâncituri și sparge câte un ou în fiecare. Acoperă și gătește până se încheagă ouăle.",
  ),
  meal(
    "tocanita",
    "Tocăniță de pui cu cartofi",
    50,
    520,
    36,
    { pulpe_de_pui: 250, cartofi: 250, ceapa: 60, ardei: 75, rosii: 100 },
    "Rumenește pulpele în tigaie cu pielea în jos. Adaugă ceapa, ardeiul și roșiile tocate.",
    "Pune cartofii cuburi, acoperă cu apă și fierbe la foc mic până se înmoaie cartofii și carnea este complet gătită.",
  ),
  meal(
    "salata-ton",
    "Salată caldă cu ton și fasole",
    12,
    390,
    36,
    { conserva_ton: 100, fasole_rosie: 200, ceapa: 40, rosii: 100 },
    "Scurge fasolea și încălzește-o cu roșiile tăiate în cubulețe.",
    "Pune tonul scurs deasupra. Amestecă ușor și servește cu ceapă tăiată fin.",
  ),
  meal(
    "omleta",
    "Omletă țărănească cu telemea",
    12,
    425,
    31,
    { oua_M: 3, branza_telemea: 60, rosii: 100, unt_82: 5 },
    "Bate ouăle și adaugă telemeaua mărunțită.",
    "Topește untul în tigaie. Gătește omleta până se încheagă și servește cu roșii feliate.",
  ),
  meal(
    "pui-crispy",
    "Pui crispy cu cartofi wedges",
    45,
    670,
    52,
    { piept_de_pui: 180, cartofi: 250, oua_M: 1, ovaz: 35, ulei_floarea_soarelui: 10 },
    "Taie cartofii în felii groase, unge-i cu ulei și coace-i la 200°C timp de 15 minute.",
    "Trece fâșiile de pui prin ou bătut și fulgi de ovăz zdrobiți. Așază-le în tavă lângă cartofi.",
    "Mai coace 20–25 de minute, până când puiul ajunge la 74°C în interior.",
  ),
  meal(
    "orez-cu-ou",
    "Orez cu legume și ou",
    25,
    490,
    20,
    { orez_basmati: 80, ardei: 70, broccoli: 80, oua_M: 2, ulei_floarea_soarelui: 5 },
    "Fierbe orezul și scurge-l bine. Taie legumele mărunt și rumenește-le în ulei.",
    "Mută legumele într-o parte a tigăii, adaugă ouăle bătute și gătește-le amestecând. Adaugă orezul și mai lasă 2 minute pe foc.",
  ),
  meal(
    "toast",
    "Toast cu avocado și ou",
    15,
    450,
    16,
    { paine_integrala: 70, avocado: 1, oua_M: 1 },
    "Prăjește pâinea și pasează avocado cu un praf de sare.",
    "Fierbe oul 9 minute, curăță-l și feliază-l peste pâinea unsă cu avocado.",
  ),
  meal(
    "penne-broccoli",
    "Penne cremoase cu broccoli",
    20,
    540,
    19,
    { paste_penne: 100, broccoli: 150, smantana: 70, usturoi: 5 },
    "Fierbe pastele. Adaugă broccoli în ultimele 4 minute și scurge totul.",
    "Încălzește smântâna cu usturoiul mărunțit și puțină apă de la paste. Amestecă cu pastele și broccoli.",
  ),
  meal(
    "terci",
    "Terci de ovăz cu banane",
    10,
    385,
    13,
    { ovaz: 50, lapte_3_5: 200, banane: 100 },
    "Fierbe ovăzul cu laptele la foc mic, amestecând constant 5 minute.",
    "Pasează jumătate de banană în terci și decorează cu restul tăiată rondele.",
  ),
  meal(
    "salata",
    "Salată de vară cu telemea",
    10,
    325,
    15,
    { rosii: 180, castraveti: 150, branza_telemea: 80, ceapa: 30, ulei_floarea_soarelui: 5 },
    "Spală legumele, taie-le grosier și adaugă ceapa feliată subțire.",
    "Stropește cu ulei, adaugă telemeaua tăiată cubulețe și amestecă.",
  ),
  meal(
    "pulpe-la-cuptor",
    "Pulpe la cuptor cu ardei și usturoi",
    55,
    480,
    38,
    { pulpe_de_pui: 270, ardei: 150, ceapa: 70, usturoi: 10, ulei_floarea_soarelui: 10 },
    "Pune legumele tăiate și pulpele într-o tavă și unge-le cu ulei și usturoi pisat.",
    "Coace la 200°C aproximativ 45 de minute, până când carnea atinge 74°C lângă os.",
  ),
].map((r, image) => ({ ...r, image }));
export function scaled(r: Recipe, n: number, owned: string[] = []): Needs {
  return Object.fromEntries(
    Object.entries(r.needs)
      .filter(([id]) => !owned.includes(id))
      .map(([id, q]) => [id, q * n]),
  );
}
