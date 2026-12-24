# Verificarea ofertelor din 24 decembrie 2026

Acesta este raportul inițial pentru șapte lanțuri. [Verificarea extinsă](live-expansion.md) include sursele online, ofertele suplimentare și trecerea dintre trei ediții Mega Image.

**19 oferte active din 5 magazine, pentru 10 din cele 25 de ingrediente.** Am comparat cantitățile, prețurile și perioadele importate cu paginile comercianților. Am folosit ora locală din București. Perioadele includ ultima zi. Linkurile pot expira după înlocuirea cataloagelor.

Testul `npm run test:live` a folosit o bază SQLite în memorie, fără oferte anterioare, fără date demo și fără chei Vision. A ieșit cu codul 1 deoarece două magazine nu aveau oferte active verificate. Rularea `npm run sync` a salvat rezultatele în baza locală. Rularea repetată nu a duplicat ofertele.

## Lidl · 2 oferte active

[API-ul oficial v4](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) a răspuns cu HTTP 200. Din cele 13 publicații am urmărit legătura `flyerJson` pentru catalogul săptămânal național. Lista de produse era goală. Din PDF-ul oficial de 58 de pagini am extras textul etichetelor și am verificat perioada fiecărei oferte. Pe ultima pagină reducerea a început pe 23 decembrie, la două zile după începutul catalogului.

| Pagină | Produs | Cantitate | Preț anterior (lei) | Preț redus (lei) | Perioadă |
| --- | --- | ---: | ---: | ---: | --- |
| [2](https://assets.leaflets.schwarz/leaflets/pdfs/01a26488-16ec-77ab-9197-9e55333126b8/Catalogul-saptamanal-de-luni-21-12-pana-joi-24-12-00.pdf#page=2) | Roșii cherry cu ciorchine | 300 g | 12,99 | 8,99 | 21–24 dec. |
| [58](https://assets.leaflets.schwarz/leaflets/pdfs/01a26488-16ec-77ab-9197-9e55333126b8/Catalogul-saptamanal-de-luni-21-12-pana-joi-24-12-00.pdf#page=58) | Pilos telemea de vacă, minimum 47% grăsime | 400 g | 16,99 | 10,99 | 23–24 dec. |

Am inclus varianta cherry la roșii pe ciorchine deoarece eticheta precizează „cu ciorchine”. Catalogul afișează 29,96 lei/kg. Calculul 8,99 lei împărțit la 0,3 kg dă 29,97 lei/kg după rotunjire. Diferența de un ban pe kilogram nu schimbă prețul caserolei.

## Kaufland · 8 oferte active

[Pagina cataloagelor](https://www.kaufland.ro/cataloage-cu-reduceri.html) a furnizat PDF-ul de 64 de pagini. Antetul paginilor 16 și 17 indică 23–29 decembrie pentru carne, inclusiv două zile după finalul perioadei de pe copertă.

| Pagină | Produs | Cantitate | Preț anterior (lei) | Preț redus (lei) | Perioadă |
| --- | --- | ---: | ---: | ---: | --- |
| [1](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=1) | Banane | 1 kg | 6,99 | 4,99 | 21–27 dec. |
| [16](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=16) | Gustavi pulpe de pui inferioare | 1 kg | 18,49 | 15,99 | 23–29 dec. |
| [16](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=16) | Gustavi pulpe de pui cu spate, refrigerate | 1 kg | 14,99 | 12,99 | 23–29 dec. |
| [16](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=16) | La Provincia piept de pui dezosat | 1 kg | 37,99 | 32,99 | 23–29 dec. |
| [17](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=17) | Fragedo pulpe de pui dezosate | 1 kg | 28,79 | 24,99 | 23–29 dec. |
| [28](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=28) | Vreau din România smântână 20% | 900 g | 13,99 | 10,49 | 21–27 dec. |
| [28](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=28) | Covalact de Țară smântână 20% | 370 g | 11,29 | 8,29 | 21–27 dec. |
| [29](https://assets.leaflets.schwarz/leaflets/pdfs/01a28465-792b-7a92-b5c0-d038775d1f28/Kaufland-21-12-2026-27-12-2026-00.pdf#page=29) | Hochland telemea de vacă | 1 kg | 59,99 | 44,99 | 21–27 dec. |

## Penny · 2 oferte active

Am comparat câmpurile JSON din paginile pliantului național cu prețurile vizibile în lista de produse.

| Pagină | Produs | Cantitate | Preț anterior (lei) | Preț redus (lei) | Perioadă |
| --- | --- | ---: | ---: | ---: | --- |
| [1](https://www.penny.ro/categorie/oferte-site-kw-52-pliant-national-kw-52-2026) | Boni de Tot smântână 20% | 400 g | 6,09 | 5,29 | 23–29 dec. |
| [2](https://www.penny.ro/categorie/oferte-site-kw-52-pliant-national-kw-52-2026?page=2) | Brocoli | 450 g | 6,59 | 4,99 | 23–29 dec. |

## Carrefour · 1 ofertă activă

Catalogul Hyper disponibil pentru București avea 41 de pagini. Am comparat textul din Publitas cu [imaginea paginii 16](https://view.publitas.com/42677/3607653/pages/21f275c5-9410-4ed1-9c26-6d77ac88abba-at1600.jpg) și perioada cu cea de pe copertă.

| Pagină | Produs | Cantitate | Preț anterior (lei) | Preț redus (lei) | Perioadă |
| --- | --- | ---: | ---: | ---: | --- |
| [16](https://cataloage.carrefour.ro/hyper-44-mr-x-mas-food-16-12-27-12-2026/page/16) | Carrefour Extra telemea de vacă în saramură | 1 kg | 39,99 | 33,99 | 16–27 dec. |

## Auchan · 6 oferte active

[Catalogul Auchan](https://www.auchan.ro/cataloagele-auchan/catalog-auchan) avea 63 de pagini. Am verificat datele JSON cu pozițiile cuvintelor pe imaginile din Digital Catalogue.

| Pagină | Produs | Cantitate | Preț anterior (lei) | Preț redus (lei) | Perioadă |
| --- | --- | ---: | ---: | ---: | --- |
| [6](https://eu1.digital-catalogue.com/storage/auchan-romania-sa-bgmk/bic3b9ah7azgfil3syxfsw6zv3tkehcfjsrzj47j/common/data/0006.webp) | Auchan piept de pui dezosat | 1 kg | 33,09 | 24,99 | 16–31 dec. |
| [6](https://eu1.digital-catalogue.com/storage/auchan-romania-sa-bgmk/bic3b9ah7azgfil3syxfsw6zv3tkehcfjsrzj47j/common/data/0006.webp) | Auchan pulpe inferioare de pui gastro | 1 kg | 16,19 | 11,99 | 16–31 dec. |
| [13](https://eu1.digital-catalogue.com/storage/auchan-romania-sa-bgmk/bic3b9ah7azgfil3syxfsw6zv3tkehcfjsrzj47j/common/data/0013.webp) | Zuzu lapte integral 3,5% | 1 l | 10,29 | 7,49 | 16–31 dec. |
| [14](https://eu1.digital-catalogue.com/storage/auchan-romania-sa-bgmk/bic3b9ah7azgfil3syxfsw6zv3tkehcfjsrzj47j/common/data/0014.webp) | Delaco telemea de vacă în saramură | 400 g | 24,39 | 16,99 | 16–31 dec. |
| [15](https://eu1.digital-catalogue.com/storage/auchan-romania-sa-bgmk/bic3b9ah7azgfil3syxfsw6zv3tkehcfjsrzj47j/common/data/0015.webp) | Toneli ouă cod 3, mărimea M | 30 buc. | 38,99 | 29,99 | 16–31 dec. |
| [15](https://eu1.digital-catalogue.com/storage/auchan-romania-sa-bgmk/bic3b9ah7azgfil3syxfsw6zv3tkehcfjsrzj47j/common/data/0015.webp) | Auchan unt 82% | 200 g | 8,49 | 6,99 | 16–31 dec. |

## Mega Image și Profi · 0 oferte active

- **Mega Image** a furnizat o revistă de 28 de pagini. [Pagina 19](https://view.publitas.com/33459/3632708/pdfs/45f836b8-5bc9-4c92-8fd6-7792c1329d6d.pdf#page=19) prezintă telemea de vacă Président de 350 g la 16,79 lei, de la 20,99 lei. Perioada tipărită este 28 decembrie 2026 – 3 ianuarie 2027. Oferta a fost salvată pentru acele zile și exclusă din totalul activ. Am exclus și ofertele condiționate de [cardul Connect](https://www.mega-image.ro/loyalty/beneficiile-cardului).
- **Profi** a răspuns cu HTTP 403 și a cerut verificare interactivă la accesarea [listei de reviste](https://www.profi.ro/reviste-ro/), a [revistei Profi Super](https://www.profi.ro/revista/revista-profi-super/) și a [promoțiilor](https://www.profi.ro/promotii/). Nu am putut verifica produse sau prețuri. Sincronizarea a înregistrat o eroare și zero oferte.

## Efectul asupra planificatorului

La două porții, o singură rețetă din 15 a avut prețuri pentru toate ingredientele. Pentru omletă, cele două pachete Lidl au costat 19,98 lei, iar ouăle și untul Auchan au costat 36,98 lei. **Totalul la casă a fost de 56,96 lei** pentru pachete întregi. Lista activă nu a inclus niciuna dintre cele 175 de oferte demo.

Rezultatul măsoară acoperirea din ziua verificării. Nu confirmă stocurile locale, acoperirea integrală a cataloagelor sau funcționarea pe mai multe săptămâni consecutive. La schimbarea pliantelor se poate repeta testul din [README](../README.md#test-cu-date-live).
