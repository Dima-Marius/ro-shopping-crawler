# Acoperirea prețurilor în București · 24 decembrie 2026

Am rulat `npm run test:live` cu sursele publice, într-o bază SQLite în memorie, fără chei Vision, prețuri demo sau date din importuri anterioare. Fiecare rețetă presupune două porții, toate ingredientele de pe listă, pachete întregi și maximum două surse. Totalurile exclud livrarea și valoarea minimă a comenzii. Prețurile, stocurile și linkurile se pot schimba.

| Selecție | Surse cu prețuri | Prețuri | Ingrediente | Rețete complete |
| --- | ---: | ---: | ---: | ---: |
| [Verificarea inițială](live-verification.md) | 5/7 | 19 | 10/25 | 1/15 |
| Reduceri cu perioadă confirmată | 8/13 | 38 | 16/25 | 3/15 |
| Reduceri și prețuri online observate azi | 11/13 | 310 | 25/25 | 15/15 |

Cele 272 de prețuri suplimentare se folosesc doar în ziua observării, în fusul Europe/Bucharest. Reducerile au atât preț anterior, cât și perioadă de valabilitate. Nu am găsit reduceri eligibile pentru castraveți cornichon, usturoi, ardei gras, orez basmati, penne rigate, ulei de floarea-soarelui, pâine integrală, ton în suc propriu sau avocado Hass.

## Rezultate pe surse

| Sursă | Reduceri active | Prețuri suplimentare | Ce am verificat |
| --- | ---: | ---: | --- |
| [Penny](live-verification.md#penny--2-oferte-active) | 2 | 0 | Pliant național, produse din paginile săptămânii |
| [Kaufland](https://www.kaufland.ro/cataloage-cu-reduceri.html) | 8 | 0 | Perioadele specifice paginilor au prioritate |
| [Lidl](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) | 2 | 0 | Catalogul din 21–24 decembrie. Ediția din 27 decembrie – 3 ianuarie nu a furnizat reduceri confirmate la import |
| [Carrefour](https://carrefour.ro/cataloage) | 1 | 0 | Catalog Hyper pentru București |
| [Auchan](https://www.auchan.ro/cataloagele-auchan/catalog-auchan) | 6 | 0 | Paginile și coloanele catalogului |
| [Mega Image](https://revista.mega-image.ro/) | 1 | 0 | Iaurt Olympus din ediția 50. O ofertă din ediția 51 începe pe 28 decembrie |
| [Freshful](https://www.freshful.ro/oferte) | 9 | 0 | Produse disponibile în campaniile publice, fără Genius sau cumpărături multiple |
| [Sezamo](https://www.sezamo.ro/cautare?q=lapte&companyId=1) | 9 | 127 | Zona București, categorie, cantitate și preț pe unitate. Data finală a reducerii apare și pe pagina produselor |
| [Bringo](https://www.bringo.ro/ro/carrefour_orhideea/products/1008-ro/548464) | 0 | 124 | Carrefour Orhideea. Se verifică magazinul pe fiecare produs. Datele campaniilor de transport sunt excluse |
| [Wolt](https://wolt.com/ro/rou/bucharest/venue/profi-bd-timisoara-101-bucuresti-3717) | 0 | 18 | Doar Profi Bd. Timișoara 101, București, magazinul 3717 |
| [Auchan online](https://www.auchan.ro/castraveti-cornichon-1-kg/p) | 0 | 3 | Legume proaspete, inclusiv castraveți cornichon la 13,99 lei/kg |
| [Profi](https://www.profi.ro/reviste-ro/) | 0 | 0 | HTTP 403 cu verificare interactivă |
| [Froo](https://froo.ro/frooferta/) | 0 | 0 | Campania 23 decembrie – 5 ianuarie. Telemeaua avea preț „de la”. Nu am găsit o reducere eligibilă la preț fix |

Am încercat și [revista Profi Super](https://www.profi.ro/revista/revista-profi-super/), [pagina de promoții](https://www.profi.ro/promotii/), [fluxul public](https://www.profi.ro/feed/) și [indexul sitemap](https://www.profi.ro/sitemap_index.xml). Toate au cerut verificare interactivă. Nu am putut confirma un flux public alternativ al comerciantului. Wolt oferă prețuri pentru livrare la o singură locație. Aplicația le păstrează separat de prețurile din magazin. Bringo folosește adresa din București deoarece selecția generică a returnat și Carrefour Felicia din Iași.

## Cele 19 reduceri adăugate

Prețurile sunt în lei, pentru cantitatea afișată. Perioadele includ ultima zi. Pentru celelalte 19 reduceri, vezi [produsele din verificarea inițială](live-verification.md).

| Sursă | Produs | Cantitate | Anterior | Redus | Perioadă |
| --- | --- | ---: | ---: | ---: | --- |
| Mega Image | [OLYMPUS IAURT CU SPECIFIC GRECESC, 10% GRĂSIME](https://view.publitas.com/33459/3610597/pdfs/b1934ddd-3034-4bc4-80dd-8882afe36352.pdf?response-content-disposition=attachment%3B+filename%2A%3DUTF-8%27%27MEGA%2520IMAGE%2520-%2520Rev%2520nr%252050%25202026_e-comm.pdf#page=18) | 900 g | 22,99 | 20,69 | 2026-12-17 – 2026-12-27 |
| Freshful | [Napolact Lapte din inima Ardealului 3.5% grăsime](https://www.freshful.ro/p/100030287-napolact-lapte-din-inima-ardealului-3-5-grasime-1l) | 1 L | 10,99 | 9,49 | 2026-12-21 – 2026-12-27 |
| Freshful | [Agricola Ouă Fericite de la găini crescute în aer liber, mărime M](https://www.freshful.ro/p/100038973-agricola-oua-fericite-de-la-gaini-crescute-in-aer-liber-marime-m-15-buc) | 15 buc | 25,99 | 19,99 | 2026-12-22 – 2026-12-27 |
| Freshful | [Fortin Fulgi de ovăz](https://www.freshful.ro/p/100096507-sanovita-fulgi-de-ovaz-500g) | 500 g | 8,99 | 6,99 | 2026-12-22 – 2026-12-27 |
| Freshful | [Dublin Dairy Unt irlandez natural, nesărat, 82% grăsime](https://www.freshful.ro/p/100145106-dublin-dairy-unt-irlandez-natural-nesarat-82-grasime-200g) | 200 g | 15,49 | 10,99 | 2026-12-22 – 2026-12-27 |
| Freshful | [Din Grădină by Freshful Cartofi albi România](https://www.freshful.ro/p/100171049-din-gradina-by-freshful-cartofi-albi-romania-2-5kg) | 2,5 kg | 8,99 | 7,79 | 2026-12-21 – 2026-12-27 |
| Freshful | [Hochland Telemea de vacă cu gust intens](https://www.freshful.ro/p/100197991-hochland-telemea-de-vaca-cu-gust-intens-350g) | 350 g | 22,49 | 17,99 | 2026-12-22 – 2026-12-27 |
| Freshful | [Angus Farm Carne tocată de vită Angus 100% Grass-Fed](https://www.freshful.ro/p/100214829-angus-farm-carne-tocata-de-vita-angus-100-grass-fed-500g) | 500 g | 59,99 | 44,99 | 2026-12-22 – 2026-12-27 |
| Freshful | [Dodoni Iaurt grecesc 10% grăsime](https://www.freshful.ro/p/100217254-dodoni-iaurt-grecesc-10-grasime-150g) | 150 g | 6,99 | 4,99 | 2026-12-22 – 2026-12-27 |
| Freshful | [Dodoni Iaurt grecesc 10% grăsime](https://www.freshful.ro/p/100217255-dodoni-iaurt-grecesc-10-grasime-500g) | 500 g | 19,49 | 13,99 | 2026-12-22 – 2026-12-27 |
| Sezamo | [Olympus Iaurt cu specific grecesc 10%](https://www.sezamo.ro/12492-olympus-iaurt-cu-specific-grecesc-10) | 900 g | 22,45 | 18,69 | 2026-12-21 – 2026-12-28 |
| Sezamo | [KERRYGOLD Unt dulce 82%](https://www.sezamo.ro/13607-kerrygold-unt-dulce-82) | 200 g | 19,19 | 18,04 | 2026-12-21 – 2026-12-28 |
| Sezamo | [Napolact Lapte 3.5% PET](https://www.sezamo.ro/21988-napolact-lapte-3-5-pet) | 1,5 L | 18,29 | 14,26 | 2026-12-15 – 2026-12-31 |
| Sezamo | [Elle&Vire Unt gourmet nesarat 82%](https://www.sezamo.ro/22573-elle-vire-unt-gourmet-nesarat-82) | 200 g | 18,35 | 9,99 | 2026-12-23 – 2026-12-24 |
| Sezamo | [NUCET Unt 82% grasime](https://www.sezamo.ro/26162-nucet-unt-82-grasime) | 200 g | 19,29 | 16,39 | 2026-11-22 – 2026-12-31 |
| Sezamo | [Naturavit Fasole rosie fiarta](https://www.sezamo.ro/38891-naturavit-fasole-rosie-fiarta) | 570 g | 11,49 | 7,83 | 2026-12-20 – 2026-12-27 |
| Sezamo | [ECO Ceapa galbena romaneasca](https://www.sezamo.ro/48280-eco-ceapa-galbena-romaneasca) | 1 kg | 11,99 | 9,99 | 2026-12-19 – 2026-12-30 |
| Sezamo | [OLYMPUS Telemea de vaca](https://www.sezamo.ro/8226-olympus-telemea-de-vaca) | 350 g | 18,99 | 16,91 | 2026-12-21 – 2026-12-28 |
| Sezamo | [Napolact Telemea de vaca Gust Domol](https://www.sezamo.ro/8841-napolact-telemea-de-vaca-gust-domol) | 350 g | 19,79 | 15,43 | 2026-12-15 – 2026-12-31 |

## Costul coșurilor pentru două porții

Fiecare identificator corespunde unei pagini din `/retete/`. Semnul „—” indică un coș incomplet. Ultimele două coloane includ și prețurile observate în ziua testului. Produsele la kilogram sunt calculate în unități de 1 kg.

| Rețetă | Doar reduceri | Total cu prețuri online | Surse pentru total |
| --- | --- | ---: | --- |
| `pui-cu-orez` | — | 47,35 lei | Penny + Bringo |
| `paste-bolognese` | — | 63,44 lei | Lidl + Bringo |
| `ciorba-radauteana` | — | 45,70 lei | Sezamo + Bringo |
| `bol-proteic` | 25,97 lei · Kaufland + Freshful | 22,26 lei | Kaufland + Bringo |
| `shakshuka` | — | 47,04 lei | Lidl + Sezamo |
| `tocanita` | — | 45,25 lei | Lidl + Sezamo |
| `salata-ton` | — | 28,62 lei | Lidl + Bringo |
| `omleta` | 50,96 lei · Lidl + Freshful | 30,86 lei | Lidl + Sezamo |
| `pui-crispy` | — | 38,91 lei | Bringo + Wolt |
| `orez-cu-ou` | — | 39,95 lei | Penny + Sezamo |
| `toast` | — | 23,87 lei | Sezamo + Bringo |
| `penne-broccoli` | — | 23,76 lei | Penny + Sezamo |
| `terci` | 21,47 lei · Kaufland + Freshful | 13,78 lei | Kaufland + Sezamo |
| `salata` | — | 71,95 lei | Sezamo + Auchan online |
| `pulpe-la-cuptor` | — | 41,15 lei | Sezamo + Wolt |

## Schimbarea edițiilor săptămânale

`npm run test:rollover` a descărcat trei publicații reale și PDF-urile lor într-un test cu ceas controlat și bază SQLite temporară pe disc. Testul a redirecționat doar alegerea ediției inițiale către pagina arhivată a fiecărei reviste. Citirea paginilor, validarea și scrierea în bază au folosit codul aplicației.

1. [Ediția 49](https://revista.mega-image.ro/rev-nr-49-2026_e-comm/) a furnizat fasole roșie la 8,79 lei până pe 16 decembrie inclusiv. La ora 00:00 din 17 decembrie oferta a fost arhivată.
2. [Ediția 50](https://revista.mega-image.ro/rev-nr-50-2026_e-comm/) a furnizat iaurtul Olympus la 20,69 lei, pagina 18. Pe 24 decembrie, la preluarea noii ediții, iaurtul era încă activ. O bază goală a recuperat aceeași ofertă din ediția precedentă.
3. [Ediția 51](https://revista.mega-image.ro/rev-nr-51-2026_e-comm/) a furnizat telemea Président 350 g la 16,79 lei, pagina 19. Importul repetat a returnat `Neschimbat`, cu trei cataloage și trei oferte în bază. La ora 00:00 din 28 decembrie, iaurtul a expirat și telemeaua a devenit activă fără alt import. La ora 00:00 din 4 ianuarie 2027 s-a încheiat și această ofertă.

Verificarea acoperă trecerea dintre ediții și schimbarea anului cu ceasul testului. Funcționarea neîntreruptă a programării pe un server găzduit rămâne de verificat.

## Reproducere și interpretare

- `npm test` a trecut toate cele 42 de teste. `npm run typecheck`, `npm run build` și `npm run test:rollover` au reușit.
- `npm run test:live -- Penny Kaufland "Mega Image" Lidl Carrefour Auchan Freshful Sezamo` a verificat din nou cele opt surse cu reduceri și a ieșit cu codul 0. Am obținut aceleași 38 de reduceri, 16 ingrediente și 3 rețete complete.
- `npm run test:live` și `npm run sync` au ieșit cu codul 1. Ambele cer cel puțin o reducere activă pentru fiecare sursă solicitată. Bringo, Wolt și Auchan online au furnizat doar prețuri observate. Profi și Froo nu au furnizat prețuri eligibile.
- Două rulări `npm run sync` pe baza aplicației au produs aceleași totaluri. La repetare, toate cele 11 surse cu prețuri au raportat `Neschimbat`.
- În browser, radarul a trecut de la 38 la 310 prețuri. Filtrul de reduceri a limitat lista de rețete cu preț complet de la 15 la 3. Pentru omletă, cele două selecții au afișat 50,96 lei și 30,86 lei.
