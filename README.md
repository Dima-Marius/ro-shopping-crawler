# Early Bird

*Catch the best deals.*

Catalog de oferte săptămânale din București, planificator de rețete și listă de cumpărături în limba română. Next.js App Router, TypeScript, Tailwind, Lucide, Drizzle și SQLite. Recomandat Node.js 24 LTS cu npm.

```sh
npm ci
npm run seed
npm run sync
npm run dev
```

Deschide http://localhost:3000. Prima accesare inițializează automat baza locală. Nu sunt necesare conturi, fișiere încărcate sau chei API. Pentru unele produse sunt disponibile fotografiile comercianților. Celelalte imagini și pictograme sunt ilustrative. Prețurile demo sunt fictive. În absența ofertelor publicate și active se afișează 175 de oferte demo cu perioade săptămânale mobile. La prima ofertă reală activă se comută pe date reale, fără a completa lipsurile cu prețuri fictive.

**Catalogul acceptă produse din orice categorie.** Cele 25 de ingrediente servesc la calculul rețetelor. O ofertă cu prețuri și perioadă verificate poate apărea în catalog chiar dacă nu intră în nicio rețetă. Vezi [verificarea din 2 ianuarie 2027](docs/weekly-offers.md).

- `/` afișează implicit ofertele active cu perioadă confirmată. Eticheta „Preț de catalog” indică o sumă publicată în pliant fără un preț anterior verificat. Aceste produse nu primesc procent de reducere. În „Magazine” poți include separat reducerile observate azi fără perioadă publicată sau toate prețurile online observate azi. Selecția săptămânii pune în față reduceri alimentare din mai multe categorii, apoi restul catalogului în ordinea reducerii. Alege „Reducere maximă” pentru ordinea strictă. Filtrează după categorie și magazin, caută cu tasta / și apasă „Mai multe oferte” pentru următoarele 24 de produse. Produsele fără asociere la rețete se compară după nume, marcă și unitate.
- `/retete` calculează prețul per porție pentru două persoane, inclusiv cu prețurile online observate azi. Bifează „Doar oferte cu perioadă confirmată” pentru a limita selecția. Buget înseamnă maximum 10 lei/porție, „Bogate în proteine” minimum 30 g proteine. Valorile nutritive sunt orientative.
- `/retete/pui-cu-orez` permite scalarea la 1–6 porții și excluderea proviziilor. Toate costurile sunt în bani. Cantitățile sunt în g, ml sau bucăți. Optimizarea compară 13 surse și 78 de perechi, permițând combinarea pachetelor de dimensiuni diferite. Produsele la kilogram sunt modelate ca pachete fixe. Clasamentul exclude coșurile incomplete din alegerea câștigătorului. Estimarea exclude livrarea și valoarea minimă a comenzii. Fiecare canal de vânzare are propriul coș.
- `/lista` păstrează o copie a prețurilor în localStorage pe acest dispozitiv, semnalează ofertele expirate și permite copierea ca text. Aplicația nu trimite mesaje.
- `/admin/sync` gestionează sursele, importul manual, jurnalele, costul estimat în USD și aprobarea ofertelor.

## Catalog și programare

`npm run sync` scrie în SQLite și păstrează importurile reușite chiar dacă un alt magazin eșuează. `npm run sync -- Lidl` actualizează un singur lanț. Codul de ieșire este 1 dacă un magazin solicitat nu are reduceri confirmate active, chiar dacă furnizează prețuri online, sau sincronizarea are erori. Aplicația poate porni și în acest caz. Datele demo sunt separate de ofertele importate.

Serverul Node pornește node-cron prin instrumentation. La 07:00 Europe/Bucharest rulează Lidl luni, Kaufland, Penny, Carrefour și Froo miercuri, Mega Image, Profi și Auchan joi. Freshful, Sezamo, Bringo, Wolt și Auchan online se actualizează zilnic la 07:00. Fără chei Vision, la aceeași oră se reiau și sursele oficiale fără acoperire sau cu ultima rulare eșuată ori parțială. La 00:00 se arhivează ofertele expirate. Prețurile observate dispar la schimbarea zilei și reapar la următorul import reușit. Serverul trebuie să ruleze la ora respectivă.

Pentru programare externă setează `LOCAL_CRON=0` și o valoare secretă aleatorie pentru `CRON_SECRET`. Endpoint-ul GET `/api/cron/sync-catalogs` cere antetul `Authorization: Bearer <CRON_SECRET>` și declanșează toate magazinele. Cu `?scheduled=1` respectă ora locală și grupurile de mai sus. Fișierul vercel.json include ferestrele UTC pentru ambele regimuri orare. Endpoint-ul este compatibil cu Vercel Cron, însă instalarea implicită necesită disc persistent cu drept de scriere pentru SQLite. Funcțiile serverless cu stocare efemeră nu asigură persistența.

**Ține aplicația pe un calculator sau într-o rețea privată de încredere.** Administrarea nu are autentificare. Înainte de expunere publică, restricționează accesul la interfața de administrare și la acțiunile serverului prin infrastructură. Secretul cron protejează numai ruta cron.

### Surse și extracție locală

Nu sunt necesare încărcări săptămânale, automatizarea unui browser sau chei API pentru cititoarele locale. Pentru o reducere confirmată, produsul trebuie să aibă o sursă, o perioadă confirmată, o cantitate compatibilă, un preț tăiat și o reducere coerentă. Prețurile online fără o reducere confirmată au etichetă și link către produs. Se folosesc doar în ziua observării. Afișăm procentul doar dacă există atât prețul de referință, cât și prețul redus. Categoria se estimează din denumire și marcă. O asociere la rețete este opțională. Unele produse lipsesc dacă paginile conțin imagini fără text, coloane intercalate, prețuri condiționate sau cantități ambigue.

| Magazin | Descoperire și validare |
| --- | --- |
| [Lidl](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) | Din JSON v4 se aleg cataloagele naționale săptămânale și se urmează `flyerJson`. Dacă lista de produse este goală, textul PDF oferă prețuri, procente și cantități. Se verifică antetul paginii sau al paginii alăturate. Cititorul recunoaște etichetele laterale, seturile, multipachetele și masa solidă indicată pentru calculul prețului unitar. |
| [Kaufland](https://www.kaufland.ro/cataloage-cu-reduceri.html) | Din secțiunea `catalog` se preiau perioada și PDF-ul. Intervalul explicit din antetul unei pagini are prioritate asupra copertei. |
| [Penny](https://www.penny.ro/oferte) | Verificăm categoria națională și categoria săptămânii. Când paginile Nuxt nu conțin prețuri, citim și [pliantul oficial](https://www.penny.ro/vezi-pliantele-saptamanii) cu OCR local. Verificăm coperta, prețul pe unitate și o corespondență unică în lista de produse. |
| [Profi](https://www.profi.ro/revista/revista-profi-super/) | Citim textul revistei din Flipsnack și perioada tipărită pe copertă. Dacă site-ul returnează 403, verificăm ultima legătură publicată. O ediție expirată nu intră în radar. |
| [Mega Image](https://revista.mega-image.ro/) | PDF din configurația Publitas. Se verifică și ediția precedentă dacă perioada de pe copertă include ziua curentă. Fiecare preț respectă intervalul paginii. Sunt excluse etichetele Connect și prețurile condiționate recunoscute. |
| [Carrefour](https://carrefour.ro/cataloage) | Registrul `allCatalogues`, cataloage Hyper pentru București și textul `spreads.json` din Publitas. Pentru coloane intercalate, Tesseract citește local etichetele roșii orizontale din imagine. Se verifică numele, cantitatea, prețul și procentul în textul paginii și se cere un singur preț anterior compatibil. Modelul de limba română vine din npm. Nu necesită cheie sau servicii externe de OCR. |
| [Auchan](https://www.auchan.ro/cataloagele-auchan) | Dacă Digital Catalogue nu conține o ediție activă, verificăm perioada din bannerul de pe pagina principală și parcurgem colecția [Top Deals](https://www.auchan.ro/catalog-auchan/oferte-promo). Nu aplicăm perioada campaniei promoțiilor generale. |
| [Freshful](https://www.freshful.ro/oferte) | Campanii active și paginare din JSON-ul paginii. Verifică legătura dintre produs și campanie, disponibilitatea, perioada, procentul și prețul pe unitate. Exclude Genius și reducerile de volum. |
| [Sezamo](https://www.sezamo.ro/cautare?q=lapte&companyId=1) | Căutări în departamentele publice și după termeni de produs pentru București. Rezultatele pot fi parțiale. Verifică produsul din pagină, stocul și categoria. Pentru reduceri verifică și data afișată. Exclude condițiile de abonament, cod sau cantitate. |
| [Bringo](https://www.bringo.ro/ro/store/carrefour_orhideea/oferte-catalog-6) | Catalog paginat și căutări la Carrefour Orhideea. Verifică adresa, magazinul, identificatorul și concordanța prețului de pe etichetă cu datele produsului. |
| [Wolt](https://wolt.com/ro/rou/bucharest/venue/profi-bd-timisoara-101-bucuresti-3717) | Categorii publice de la Profi Bd. Timișoara 101. Prețurile se aplică doar acestei locații pe Wolt. |
| [Auchan online](https://www.auchan.ro/promotii) | Colecția de promoții VTEX se parcurge pe departamente, câte 50 de produse pe pagină. Sunt excluse prețurile condiționate de card. Pentru legume proaspete există și o selecție de prețuri obișnuite. Se compară JSON-LD cu eticheta produsului disponibil, inclusiv prețul la kilogram. |
| [Froo](https://froo.ro/frooferta/) | Campania Frooferta. Se caută reduceri cu preț fix, perioadă și cantitate. Sunt excluse prețurile „de la”, cele din aplicație și pachetele condiționate. |

Cititoarele depind de structura paginilor și a etichetelor. O săptămână fără oferte eligibile poate avea același efect ca o schimbare de format. Verifică jurnalul din `/admin/sync` și paginile sursă din rezultatul testului live. Compară ofertele pe care intenționezi să le folosești cu prețurile locale. Cataloagele naționale nu confirmă stocul sau prețul în fiecare magazin.

### Persistență și limite

- Descoperirea are 60 de secunde pentru cataloage, 195 pentru Sezamo și Auchan online, respectiv 120 pentru celelalte surse online. Procesarea are restul din 285 de secunde. Se lucrează cu maximum 100 de pagini per catalog și cel mult 160 MB per PDF pentru cititoarele locale. Cererile HTTP verifică domeniul HTTPS la fiecare redirecționare. Domeniile suplimentare de încredere se pot adăuga în `CATALOG_HOSTS`, separate prin virgulă.
- SQLite deduplică prin SHA-256 per lanț și mod. Pentru sursele oficiale, identificatorii, perioadele, versiunile sau adresele materialelor și datele structurate disponibile intră în amprentă. O corecție publicată la aceeași adresă cu metadate identice poate trece nedetectată. Catalogul și ofertele se scriu în aceeași tranzacție. O eroare sau o extracție goală nu blochează o nouă încercare.
- Tabelul `storefront` păstrează ultima selecție validată pentru fiecare sursă online. O actualizare reușită înlocuiește atomic selecția anterioară, inclusiv la schimbarea prețului unui produs cu aceeași adresă. Prețurile observate și reducerile au totaluri separate în `/admin/sync`.
- Ofertele cu perioadă viitoare se păstrează separat de totalul activ. Fără oferte publicate azi, o rulare poate fi marcată `Programat` sau `Verificare`. Simulările pentru surse generice fără cititor local rămân doar în jurnal și nu apar la ultimul succes.
- Opțional, copiază `.env.example` în `.env.local`. Cu `GEMINI_API_KEY` se folosește Gemini 2.5 Flash, iar cu `OPENAI_API_KEY` se poate folosi GPT-4o mini. Dacă lipsește cititorul local sau nu găsește reduceri, paginile disponibile pot fi trimise furnizorului ales. Acest pas poate genera costuri. Pragul de oprire este de 60 de cereri sau 1 USD estimat per lanț și rulare. Costul este calculat după apel și nu reprezintă o garanție de facturare. Ofertele cu scor sub 0,85 rămân la verificare.
- Sursele personalizate pot fi PDF-uri sau manifeste JSON cu `title`, `validFrom`, `validTo`, `pageImageUrls` ori `pdfUrl`. Datele folosesc formatul YYYY-MM-DD. Pentru aceste surse limita de descărcare PDF este 40 MB.

## Validare

```sh
npm run seed
npm test
npm run typecheck
npm run build
npm start
```

Datele SQLite sunt salvate implicit în cosul.sqlite. Pentru altă cale, exportă `DB_FILE` în shell înainte de pornire și înainte de seed. Seed-ul poate fi rulat repetat și păstrează datele reale și configurația surselor. Testele rulează cu SQLite în memorie, un PDF generat local și răspunsuri Vision simulate.

## Test cu date live

Rulează `npm run test:live -- Lidl` sau `npm run test:live` pentru toate cele 13 surse. Testul copiază numai registrul de surse într-o bază în memorie. Nu folosește ofertele sau amprentele salvate și nu scrie în baza aplicației. Codul 0 cere pentru fiecare lanț cel puțin o reducere reală publicată, activă azi, cu referință de pagină și fără erori. Testul raportează separat prețurile observate azi. Ele nu satisfac cerința de reducere, la fel ca ofertele viitoare, simulările și simpla descărcare a unui PDF. Cu chei configurate, aceleași reguli de cost Vision se aplică și în test.

`npm run test:rollover` descarcă trei ediții consecutive Mega Image din decembrie 2026 și verifică suprapunerea, repetarea importului, activarea și expirarea la miezul nopții în București. Folosește o bază SQLite temporară pe disc și un ceas controlat. Depinde de accesul la arhiva publică.

Vezi [raportul pentru toate categoriile](docs/weekly-offers.md), [rezultatele extinse](docs/live-expansion.md) și [verificarea inițială](docs/live-verification.md) pentru rezultate, pagini și limite. Acoperirea trebuie reverificată la schimbarea cataloagelor.
