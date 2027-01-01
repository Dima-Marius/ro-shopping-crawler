# Radarul săptămânal · 2 ianuarie 2027

Ultima rulare `npm run test:live` a verificat toate cele 13 surse în SQLite în memorie, fără simulări, date salvate sau chei Vision. Am folosit ora Bucureștiului. Cele 605 poziții din radar includ **491 de reduceri cu preț anterior** și **114 prețuri de catalog** fără procent de reducere. Dintre ele, 588 nu au corespondent în lista de ingrediente.

| Sursa oficială | Reduceri în prima rulare | Reduceri acum | Prețuri de catalog | Total acum |
| --- | ---: | ---: | ---: | ---: |
| [Lidl](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) | 16 | 36 | 102 | 138 |
| [Carrefour](https://carrefour.ro/cataloage) | 16 | 78 | 12 | 90 |
| [Kaufland](https://www.kaufland.ro/cataloage-cu-reduceri.html) | 83 | 118 | 0 | 118 |
| [Mega Image](https://revista.mega-image.ro/) | 51 | 58 | 0 | 58 |
| [Freshful](https://www.freshful.ro/oferte) | 153 | 155 | 0 | 155 |
| [Sezamo](https://www.sezamo.ro/) | 39 | 40 | 0 | 40 |
| [Froo](https://froo.ro/frooferta/) | 6 | 6 | 0 | 6 |
| **Total** | **364** | **491** | **114** | **605** |

## Ce am recuperat

- Lidl publică două pliante naționale active, de 48 și 4 pagini. Am citit etichete laterale, prețuri per 100 g, multipachete, seturi și greutăți după scurgere. Perioadele mai scurte de pe pagini au prioritate. Excludem cupoanele, ofertele Lidl Plus și cantitățile ambigue.
- Carrefour Hyper București publică textul fără coordonate. Cele două cataloage eligibile au dat împreună 35 de poziții din text. Pentru alte 55, OCR local în română a citit etichetele orizontale roșii. Acceptăm doar produse și sume regăsite în textul paginii, cu un singur preț anterior compatibil cu procentul citit. Asocierea poate greși când două produse similare sunt pe aceeași pagină. Unele etichete verticale și promoții condiționate rămân neacoperite.
- Kaufland marchează unele produse cu două asteriscuri. Recunoaștem nota care exclude magazinele din Moinești, Moșnița Nouă și Titu. Alte condiții necunoscute rămân excluse.
- Mega Image folosește și descrieri aliniate la dreapta. Ofertele cu card Connect rămân excluse. La Freshful și Sezamo disponibilitatea variază între rulări. Froo publică și prețuri „de la”, pe care le excludem.

## Prețuri online și surse incomplete

În plus, am găsit 2.084 de reduceri fără perioadă completă și 297 de prețuri obișnuite. Cu ambele opțiuni online activate, totalul ajunge la 2.986 de poziții din 10 surse. Prețurile observate expiră la schimbarea zilei.

| Sursă | Prețuri suplimentare | Limită |
| --- | ---: | --- |
| [Auchan online](https://www.auchan.ro/promotii) | 1.666 | Data tehnică de expirare a unui preț nu confirmă perioada campaniei |
| [Bringo](https://www.bringo.ro/ro/store/carrefour_orhideea/oferte-catalog-6) | 555 | Carrefour Orhideea, catalog paginat și căutări |
| [Sezamo](https://www.sezamo.ro/) | 146 | Căutări și produse vizibile în departamente. Data de final fără dată de început permite doar afișarea în ziua verificării |
| [Wolt](https://wolt.com/ro/rou/bucharest/venue/profi-bd-timisoara-101-bucuresti-3717) | 14 | O singură locație Profi |
| [Penny](https://www.penny.ro/oferte) | 0 | Paginile naționale au omis perioadele promoțiilor și după reîncercări. Unele răspunsuri anterioare aveau prețuri |
| [Profi](https://www.profi.ro/reviste-ro/) | 0 | HTTP 403 cu verificare interactivă |
| [Auchan](https://www.auchan.ro/cataloagele-auchan/catalog-auchan) | 0 | Catalogul indicat de site s-a încheiat pe 31 decembrie 2026 |

## Verificări

- Comanda live a ieșit cu codul 1. Șapte surse au trecut cerința de import fără erori cu cel puțin o reducere datată. Trei au furnizat numai prețuri online și trei nu au furnizat date active. Un import reușit nu garantează recuperarea fiecărei poziții din pliant.
- În baza locală, sincronizarea repetată a păstrat 138 poziții Lidl și 90 Carrefour. Pagina principală a răspuns cu 24 de carduri inițiale.
- Rețetele au folosit 14/25 ingrediente și 0/15 coșuri complete doar cu oferte datate. Cu prețurile zilei au rezultat 23/25 ingrediente și 12/15 coșuri pentru două porții. Lipseau bananele și castraveții cornichon.
- Au trecut cele 52 de teste, verificarea TypeScript, compilarea de producție și testul de schimbare a săptămânii cu edițiile Mega Image 49–51 într-o bază temporară cu ceas controlat.
