# Radarul săptămânal · 2 ianuarie 2027

Ultima rulare `npm run test:live` a verificat toate cele 13 surse în SQLite în memorie, fără simulări, date salvate sau chei Vision. Am folosit ora Bucureștiului. Cele 853 de poziții din radar includ **722 de reduceri cu preț anterior** și **131 de prețuri de catalog** fără procent de reducere. Dintre ele, 835 nu au corespondent în lista de ingrediente.

| Sursa oficială | Reduceri în prima rulare | Reduceri acum | Prețuri de catalog | Total acum |
| --- | ---: | ---: | ---: | ---: |
| [Lidl](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) | 16 | 36 | 102 | 138 |
| [Carrefour](https://carrefour.ro/cataloage) | 16 | 78 | 12 | 90 |
| [Kaufland](https://www.kaufland.ro/cataloage-cu-reduceri.html) | 83 | 118 | 0 | 118 |
| [Mega Image](https://revista.mega-image.ro/) | 51 | 58 | 0 | 58 |
| [Freshful](https://www.freshful.ro/oferte) | 153 | 158 | 0 | 158 |
| [Sezamo](https://www.sezamo.ro/) | 39 | 38 | 0 | 38 |
| [Froo](https://froo.ro/frooferta/) | 6 | 6 | 0 | 6 |
| [Penny](https://www.penny.ro/vezi-pliantele-saptamanii) | 0 | 27 | 6 | 33 |
| [Profi](https://www.profi.ro/revista/revista-profi-super/) | 0 | 16 | 0 | 16 |
| [Auchan](https://www.auchan.ro/catalog-auchan/oferte-promo) | 0 | 187 | 11 | 198 |
| **Total** | **364** | **722** | **131** | **853** |

## Ce am recuperat

- Lidl publică două pliante naționale active, de 48 și 4 pagini. Am citit etichete laterale, prețuri per 100 g, multipachete, seturi și greutăți după scurgere. Perioadele mai scurte de pe pagini au prioritate. Excludem cupoanele, ofertele Lidl Plus și cantitățile ambigue.
- Carrefour Hyper București publică textul fără coordonate. Cele două cataloage eligibile au dat împreună 35 de poziții din text. Pentru alte 55, OCR local în română a citit etichetele orizontale roșii. Acceptăm doar produse și sume regăsite în textul paginii, cu un singur preț anterior compatibil cu procentul citit. Asocierea poate greși când două produse similare sunt pe aceeași pagină. Unele etichete verticale și promoții condiționate rămân neacoperite.
- Kaufland marchează unele produse cu două asteriscuri. Recunoaștem nota care exclude magazinele din Moinești, Moșnița Nouă și Titu. Alte condiții necunoscute rămân excluse.
- Mega Image folosește și descrieri aliniate la dreapta. Ofertele cu card Connect rămân excluse. La Freshful și Sezamo disponibilitatea variază între rulări. Froo publică și prețuri „de la”, pe care le excludem.

## Cele trei surse recuperate

Comanda `npm run test:live -- Penny Profi Auchan` a trecut pentru cele trei surse. Prima verificare a găsit 247 de poziții. La repetarea testului, categoria săptămânii a furnizat mai multe prețuri și totalul a ajuns la 266 (52 Penny, 16 Profi și 198 Auchan). Tabelul păstrează cifrele rulării comune a celor 13 surse. Cifrele reprezintă produse verificate, fără o garanție de acoperire integrală.

- [Penny](https://www.penny.ro/vezi-pliantele-saptamanii) a publicat un PDF de 20 de pagini fără strat de text pentru perioada 30 decembrie – 5 ianuarie. Prețurile din Nuxt au variat între cereri. Am verificat 27 de reduceri din liste și 6 prețuri suplimentare prin OCR. Pentru acestea din urmă, prețul tăiat nu a putut fi confirmat. Geometria etichetelor este specifică ediției, iar citirea exclude etichetele de card recunoscute.
- [Revista Profi](https://www.profi.ro/revista/revista-profi-super/) trimite la [Flipsnack](https://player.flipsnack.com/index.html?hash=OTY3OENDRjZBRUQrdTNxMXF3YTk1ZQ%3D%3D). Site-ul a returnat HTTP 403 aplicației. Cititorul public a furnizat textul și perioada 26 decembrie – 3 ianuarie. Dacă adresa se schimbă în timpul blocării, importul va necesita verificarea noii legături. Textul conține coloane amestecate și unele denumiri incomplete.
- [Pagina principală Auchan](https://www.auchan.ro/) a indicat 2–12 ianuarie pentru [Top Deals](https://www.auchan.ro/catalog-auchan/oferte-promo). Revista digitală se încheiase pe 31 decembrie. Colecția conținea 239 de produse. Dintre ele, 198 au trecut verificările de preț, vânzător, stoc și cantitate. Sunt prețuri publicate online pentru campanie. Disponibilitatea locală poate varia.

## Prețuri online și surse incomplete

În plus, am găsit 2.070 de reduceri fără perioadă completă și 297 de prețuri obișnuite. Cu ambele opțiuni online activate, totalul ajunge la 3.220 de poziții din 13 surse. Prețurile observate expiră la schimbarea zilei.

| Sursă | Prețuri suplimentare | Limită |
| --- | ---: | --- |
| [Auchan online](https://www.auchan.ro/promotii) | 1.652 | După eliminarea a 14 suprapuneri cu ofertele datate. Data tehnică de expirare a unui preț nu confirmă perioada campaniei |
| [Bringo](https://www.bringo.ro/ro/store/carrefour_orhideea/oferte-catalog-6) | 555 | Carrefour Orhideea, catalog paginat și căutări |
| [Sezamo](https://www.sezamo.ro/) | 146 | Căutări și produse vizibile în departamente. Data de final fără dată de început permite doar afișarea în ziua verificării |
| [Wolt](https://wolt.com/ro/rou/bucharest/venue/profi-bd-timisoara-101-bucuresti-3717) | 14 | O singură locație Profi |

## Verificări

- Comanda live a ieșit cu codul 1. Zece surse au trecut cerința de import fără erori cu cel puțin o reducere datată. Trei au furnizat numai prețuri online fără perioadă completă. Un import reușit nu garantează recuperarea fiecărei poziții din pliant.
- În baza locală, sincronizarea repetată a păstrat 138 poziții Lidl și 90 Carrefour. După a doua sincronizare Penny, baza locală a avut 873 de poziții datate. Am verificat 54 de nume distincte la Penny, cu 52 de reduceri și două prețuri din PDF. Freshful și Sezamo au avut mici variații față de testul live. Pagina principală a răspuns cu 24 de carduri inițiale.
- Rețetele au folosit 14/25 ingrediente și 0/15 coșuri complete doar cu oferte datate. Cu prețurile zilei au rezultat 23/25 ingrediente și 12/15 coșuri pentru două porții. Lipseau bananele și castraveții cornichon.
- Au trecut cele 57 de teste, verificarea TypeScript, compilarea de producție și testul de schimbare a săptămânii cu edițiile Mega Image 49–51 într-o bază temporară cu ceas controlat.
