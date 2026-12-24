# Coșul Inteligent

Radar de oferte alimentare din București, planificator de rețete și listă de cumpărături în limba română. Next.js App Router, TypeScript, Tailwind, Lucide, Drizzle și SQLite. Recomandat Node.js 24 LTS cu npm.

```sh
npm ci
npm run seed
npm run sync
npm run dev
```

Deschide http://localhost:3000. Prima accesare inițializează automat baza locală. Nu sunt necesare conturi, fișiere încărcate sau chei API. Imaginile sunt ilustrative, generate pentru aplicație. Prețurile demo sunt fictive. În absența ofertelor publicate și active se afișează 175 de oferte demo cu perioade săptămânale mobile. La prima ofertă reală activă se comută pe date reale, fără a completa lipsurile cu prețuri fictive.

- `/` afișează câștigătorii pentru trei ingrediente de referință. Prețurile sunt comparabile în cadrul aceluiași ingredient. Tasta / activează căutarea.
- `/retete` calculează prețul per porție pentru două persoane. Buget înseamnă maximum 10 lei/porție, High Protein minimum 30 g proteine. Valorile nutritive sunt orientative.
- `/retete/pui-cu-orez` permite scalarea la 1–6 porții și excluderea proviziilor. Toate costurile sunt în bani. Cantitățile sunt în g, ml sau bucăți. Optimizarea compară 7 magazine și 21 de perechi, permițând combinarea pachetelor de dimensiuni diferite. Produsele la kilogram sunt modelate ca pachete fixe. Clasamentul exclude coșurile incomplete din alegerea câștigătorului. Transportul nu este inclus.
- `/lista` păstrează o copie a prețurilor în localStorage pe acest dispozitiv, semnalează ofertele expirate și permite copierea ca text. Aplicația nu trimite mesaje.
- `/admin/sync` gestionează sursele, importul manual, jurnalele, costul estimat în USD și aprobarea ofertelor.

## Catalog și programare

`npm run sync` scrie în SQLite și păstrează importurile reușite chiar dacă un alt magazin eșuează. `npm run sync -- Lidl` actualizează un singur lanț. Codul de ieșire este 1 dacă un magazin solicitat nu are oferte reale active sau sincronizarea are erori. Aplicația poate porni și în acest caz. Datele demo sunt separate de ofertele importate.

Serverul Node pornește node-cron prin instrumentation. La 07:00 Europe/Bucharest rulează Lidl luni, Kaufland, Penny și Carrefour miercuri, Mega Image, Profi și Auchan joi. Fără chei Vision, la aceeași oră se verifică zilnic și sursele oficiale care nu acoperă ziua curentă. La 00:00 se arhivează ofertele expirate. Serverul trebuie să ruleze la ora respectivă.

Pentru programare externă setează `LOCAL_CRON=0` și o valoare secretă aleatorie pentru `CRON_SECRET`. Endpoint-ul GET `/api/cron/sync-catalogs` cere antetul `Authorization: Bearer <CRON_SECRET>` și declanșează toate magazinele. Cu `?scheduled=1` respectă ora locală și grupurile de mai sus. Fișierul vercel.json include ferestrele UTC pentru ambele regimuri orare. Endpoint-ul este compatibil cu Vercel Cron, însă instalarea implicită necesită disc persistent cu drept de scriere pentru SQLite. Funcțiile serverless cu stocare efemeră nu asigură persistența.

**Ține aplicația pe un calculator sau într-o rețea privată de încredere.** Administrarea nu are autentificare. Înainte de expunere publică, restricționează accesul la interfața de administrare și la acțiunile serverului prin infrastructură. Secretul cron protejează numai ruta cron.

### Surse și extracție locală

Nu sunt necesare încărcări săptămânale, automatizarea unui browser sau chei API pentru cititoarele locale. Prețurile trebuie să aibă o sursă, o perioadă confirmată, o cantitate compatibilă, un preț tăiat și o reducere coerentă. Filtrarea caută variantele celor 25 de ingrediente. Unele produse lipsesc dacă paginile conțin imagini fără text, coloane intercalate, prețuri condiționate sau cantități ambigue.

| Magazin | Descoperire și validare |
| --- | --- |
| [Lidl](https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/ro-RO) | Din JSON v4 se aleg cataloagele naționale săptămânale și se urmează `flyerJson`. Dacă lista de produse este goală, textul PDF oferă prețuri, procente și cantități. Se verifică antetul paginii sau al paginii alăturate și prețul pe unitate pentru pachete. |
| [Kaufland](https://www.kaufland.ro/cataloage-cu-reduceri.html) | Din secțiunea `catalog` se preiau perioada și PDF-ul. Intervalul explicit din antetul unei pagini are prioritate asupra copertei. |
| [Penny](https://www.penny.ro/oferte) | Din categoria săptămânii se urmăresc paginile pliantului național. Se citesc produsele vizibile și prețurile în bani din JSON Nuxt. Referința trimite la pagina listei. |
| [Profi](https://www.profi.ro/reviste-ro/) | Se caută legătura spre revistă. La verificarea din 24.12.2026, serverul a cerut verificare interactivă HTTP 403. Nu s-au importat oferte. |
| [Mega Image](https://revista.mega-image.ro/) | PDF din configurația Publitas. Se citește perioada de pe fiecare pagină. Sunt excluse etichetele Connect și prețurile condiționate recunoscute. |
| [Carrefour](https://carrefour.ro/cataloage) | Registrul `allCatalogues`, cataloage alimentare Hyper pentru București și textul `spreads.json` din Publitas. Se acceptă numai blocuri consecutive de preț și descriere. |
| [Auchan](https://www.auchan.ro/cataloagele-auchan/catalog-auchan) | Manifestul Digital Catalogue furnizează imaginile și fișierele JSON cu pozițiile cuvintelor. Se verifică perechile de prețuri în coloana fiecărui produs. |

Cititoarele depind de structura paginilor și a etichetelor. O săptămână fără oferte eligibile poate avea același efect ca o schimbare de format. Verifică jurnalul din `/admin/sync` și paginile sursă din rezultatul testului live. Compară ofertele pe care intenționezi să le folosești cu prețurile locale. Cataloagele naționale nu confirmă stocul sau prețul în fiecare magazin.

### Persistență și limite

- Descoperirea are 15 secunde pe lanț. Procesarea are 270 de secunde, cu maximum 100 de pagini per catalog și cel mult 160 MB per PDF pentru cititoarele locale. Cererile HTTP verifică domeniul HTTPS la fiecare redirecționare. Domeniile suplimentare de încredere se pot adăuga în `CATALOG_HOSTS`, separate prin virgulă.
- SQLite deduplică prin SHA-256 per lanț și mod. Pentru sursele oficiale, identificatorii, perioadele, versiunile sau adresele materialelor și datele structurate disponibile intră în amprentă. O corecție publicată la aceeași adresă cu metadate identice poate trece nedetectată. Catalogul și ofertele se scriu în aceeași tranzacție. O eroare sau o extracție goală nu blochează o nouă încercare.
- Ofertele cu perioadă viitoare se păstrează separat de totalul activ. Fără oferte publicate azi, o rulare poate fi marcată `Programat` sau `Verificare`. Simulările pentru surse generice fără cititor local rămân doar în jurnal și nu apar la ultimul succes.
- Opțional, copiază `.env.example` în `.env.local`. Cu `GEMINI_API_KEY` se folosește Gemini 2.5 Flash, iar cu `OPENAI_API_KEY` se poate folosi GPT-4o mini. Dacă lipsește cititorul local sau nu găsește reduceri, paginile disponibile pot fi trimise furnizorului ales. Acest pas poate genera costuri. Pragul de oprire este de 60 de cereri sau 1 USD estimat per lanț și rulare. Costul este calculat după apel și nu reprezintă o garanție de facturare. Ofertele cu scor sub 0,85 rămân la verificare.
- Sursele personalizate pot fi PDF-uri sau manifeste JSON cu `title`, `validFrom`, `validTo`, `pageImageUrls` ori `pdfUrl`. Datele folosesc formatul YYYY-MM-DD. Pentru aceste surse limita de descărcare PDF este 40 MB.

## Validare

```sh
npm run seed
npm test
npx tsc --noEmit
npm run build
npm start
```

Datele SQLite sunt salvate implicit în cosul.sqlite. Pentru altă cale, exportă `DB_FILE` în shell înainte de pornire și înainte de seed. Seed-ul poate fi rulat repetat și păstrează datele reale și configurația surselor. Testele rulează cu SQLite în memorie, un PDF generat local și răspunsuri Vision simulate.

## Test cu date live

Rulează `npm run test:live -- Lidl` sau `npm run test:live` pentru toate cele șapte magazine. Testul copiază numai registrul de surse într-o bază în memorie. Nu folosește ofertele sau amprentele salvate și nu scrie în baza aplicației. Codul 0 cere pentru fiecare lanț cel puțin o reducere reală publicată, activă azi, cu referință de pagină și fără erori. Un PDF descărcat, o simulare sau o ofertă viitoare nu satisface testul. Cu chei configurate, aceleași reguli de cost Vision se aplică și în test.

Vezi [verificarea din 24 decembrie 2026](docs/live-verification.md) pentru rezultate, pagini și limite. Acoperirea trebuie reverificată la schimbarea cataloagelor.
