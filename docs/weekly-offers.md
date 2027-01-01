# Radarul săptămânal · 2 ianuarie 2027

Am rulat `npm run test:live` pe toate cele 13 surse, cu SQLite în memorie, fără prețuri salvate, simulări sau chei Vision. Toate datele folosesc ora Bucureștiului.

| Selecție | Produse | Surse |
| --- | ---: | ---: |
| Reduceri active cu perioadă confirmată | 364 | 7 |
| Cu reducerile suplimentare observate azi | 2.446 | 9 |
| Cu toate prețurile observate azi | 2.744 | 10 |

352 dintre cele 364 de reduceri cu perioadă confirmată nu corespund niciunui ingredient din rețete. Am păstrat prețul pe pachet, unitatea, prețul anterior, sursa și perioada. Produsele precum cafeaua, detergenții sau dulciurile apar în radar chiar dacă nu apar în rețete. Categoria se estimează automat și poate fi inexactă.

## Surse

| Sursă | Reduceri datate | Prețuri suplimentare observate | Rezultatul verificării |
| --- | ---: | ---: | --- |
| [Freshful](https://www.freshful.ro/oferte) | 153 | 0 | Campanii publice active și paginare, fără Genius |
| [Kaufland](https://www.kaufland.ro/cataloage-cu-reduceri.html) | 83 | 0 | Etichete din PDF cu datele paginii |
| [Mega Image](https://revista.mega-image.ro/) | 51 | 0 | PDF-ul ediției 51 |
| [Sezamo](https://www.sezamo.ro/) | 39 | 145 | Rezultatele căutărilor după departamente și produse. Pagina dedicată reducerilor a returnat HTTP 403. O încercare anterioară a primit HTTP 429 |
| [Carrefour](https://carrefour.ro/cataloage) | 16 | 0 | Import parțial. Am citit oferte din catalogul festiv. Din catalogul nealimentar nu am putut valida perechi de prețuri și cantități |
| [Lidl](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) | 16 | 0 | Două cataloage săptămânale active |
| [Froo](https://froo.ro/frooferta/) | 6 | 0 | Prețuri fixe, fără tarife „de la” |
| [Auchan online](https://www.auchan.ro/promotii) | 0 | 1.666 | Colecția de promoții pe departamente, plus prețuri la legume. Data tehnică de expirare a unui preț nu confirmă perioada campaniei |
| [Bringo](https://www.bringo.ro/ro/store/carrefour_orhideea/oferte-catalog-6) | 0 | 555 | Carrefour Orhideea, 14 pagini de catalog și căutări. Perioadele voucherelor nu confirmă datele reducerilor |
| [Wolt](https://wolt.com/ro/rou/bucharest/venue/profi-bd-timisoara-101-bucuresti-3717) | 0 | 14 | Prețuri de livrare la Profi Bd. Timișoara 101 |
| [Penny](https://www.penny.ro/oferte) | 0 | 0 | În ultima rulare produsele din pliantul național nu mai aveau datele publice de preț și valabilitate din prima verificare |
| [Profi](https://www.profi.ro/reviste-ro/) | 0 | 0 | Verificare interactivă HTTP 403 |
| [Auchan](https://www.auchan.ro/cataloagele-auchan/catalog-auchan) | 0 | 0 | Catalogul indicat de site s-a încheiat pe 31 decembrie 2026 |

Cele 2.380 de prețuri suplimentare din tabel includ 2.082 de reduceri observate fără perioadă confirmată și 298 de prețuri obișnuite. La schimbarea zilei dispar până la o nouă verificare. Rezultatele reprezintă ofertele pe care cititoarele le-au putut valida. Paginile fără text, cantitățile ambigue, ofertele condiționate și rezultatele de căutare limitate împiedică o numărătoare exhaustivă.

## Verificări

- Comanda live a ieșit cu codul 1. Șase surse au trecut toate condițiile, iar Carrefour a furnizat încă 16 reduceri valide dintr-un import parțial. Testul cere o reducere datată și o rulare fără erori pentru fiecare sursă solicitată.
- Rețetele au folosit 12/25 ingrediente și 0/15 coșuri complete doar din reduceri datate. Cu prețurile observate în aceeași zi au rezultat 23/25 ingrediente și 12/15 coșuri pentru două porții. Lipseau bananele și castraveții cornichon.
- Baza locală sincronizată separat a furnizat 367 de reduceri datate și 2.096 de reduceri observate. Numerele pentru Freshful și Auchan online au variat între rulări. Pagina principală a afișat 24 de carduri inițiale, cu încărcare în tranșe de 24.
- Au trecut toate cele 45 de teste, verificarea TypeScript și compilarea de producție. Testul de schimbare a săptămânii a urmărit cele trei oferte de referință din edițiile Mega Image 49–51 într-o bază temporară cu ceas controlat.
