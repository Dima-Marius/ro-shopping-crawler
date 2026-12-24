# Coșul Inteligent

Radar de oferte alimentare din București, planificator de rețete și listă de cumpărături în limba română. Next.js App Router, TypeScript, Tailwind, Lucide, Drizzle și SQLite. Recomandat Node.js 24 LTS cu npm.

```sh
npm install && npm run dev
```

Deschide http://localhost:3000. Prima accesare inițializează automat baza locală. Nu sunt necesare conturi, fișiere încărcate sau chei API. Imaginile sunt ilustrative, generate pentru aplicație. Prețurile demo sunt fictive. În absența ofertelor publicate și active se afișează 175 de oferte demo cu perioade săptămânale mobile. La prima ofertă reală activă se comută pe date reale, fără a completa lipsurile cu prețuri fictive.

- `/` afișează câștigătorii pentru trei ingrediente de referință. Prețurile sunt comparabile în cadrul aceluiași ingredient. Tasta / activează căutarea.
- `/retete` calculează prețul per porție pentru două persoane. Buget înseamnă maximum 10 lei/porție, High Protein minimum 30 g proteine. Valorile nutritive sunt orientative.
- `/retete/pui-cu-orez` permite scalarea la 1–6 porții și excluderea proviziilor. Toate costurile sunt în bani. Cantitățile sunt în g, ml sau bucăți. Optimizarea compară 7 magazine și 21 de perechi, permițând combinarea pachetelor de dimensiuni diferite. Produsele la kilogram sunt modelate ca pachete fixe. Clasamentul exclude coșurile incomplete din alegerea câștigătorului. Transportul nu este inclus.
- `/lista` păstrează o copie a prețurilor în localStorage pe acest dispozitiv, semnalează ofertele expirate și permite copierea ca text. Aplicația nu trimite mesaje.
- `/admin/sync` gestionează sursele, importul manual, jurnalele, costul estimat în USD și aprobarea ofertelor.

## Catalog și programare

Copiază opțional `.env.example` în `.env.local` și repornește serverul. Cu `GEMINI_API_KEY` se folosește Gemini 2.5 Flash. Alternativ, `OPENAI_API_KEY` activează GPT-4o mini. Paginile sunt trimise furnizorului ales. Fără chei, aplicația încearcă aceleași surse și rulează normalizarea pe date de test. Dacă sursa e inaccesibilă, jurnalul păstrează eroarea. Nicio simulare nu publică produse și nu împiedică extragerea reală ulterioară.

Serverul Node pornește node-cron prin instrumentation. La 07:00 Europe/Bucharest rulează Lidl luni, Kaufland, Penny și Carrefour miercuri, Mega Image, Profi și Auchan joi. La 00:00 se arhivează ofertele expirate. Serverul trebuie să ruleze la ora respectivă.

Pentru programare externă setează `LOCAL_CRON=0` și o valoare secretă aleatorie pentru `CRON_SECRET`. Endpoint-ul GET `/api/cron/sync-catalogs` cere antetul `Authorization: Bearer <CRON_SECRET>` și declanșează toate magazinele. Cu `?scheduled=1` respectă ora locală și grupurile de mai sus. Fișierul vercel.json include ferestrele UTC pentru ambele regimuri orare. Endpoint-ul este compatibil cu Vercel Cron, însă instalarea implicită necesită disc persistent cu drept de scriere pentru SQLite. Funcțiile serverless cu stocare efemeră nu asigură persistența.

**Ține aplicația pe un calculator sau într-o rețea privată de încredere.** Administrarea nu are autentificare. Înainte de expunere publică, restricționează accesul la interfața de administrare și la acțiunile serverului prin infrastructură. Secretul cron protejează numai ruta cron.

### Cum funcționează importul

1. Descoperirea rulează concurent, cu limite de 15 secunde pe lanț și reîncercări pentru erori tranzitorii. Pentru Lidl se citesc overview și flyer. Celelalte surse folosesc linkuri publice, JSON și iframe-uri. Sunt acceptate și surse PDF directe sau manifeste JSON cu `title`, `validFrom`, `validTo`, `pageImageUrls` ori `pdfUrl`. Datele sunt de forma YYYY-MM-DD. Domeniile HTTPS permise se află în src/lib/sync/http.ts. Adaugă doar domenii CDN de încredere în `CATALOG_HOSTS`, separate prin virgulă. Permite-le și în politica de rețea.
2. Sursele oficiale se pot schimba sau pot necesita JavaScript. Nu există automatizare de browser. Dacă nu se găsesc pagini, verifică jurnalul și actualizează URL-ul cu un manifest sau PDF oficial. Testele folosesc răspunsuri controlate, fără dependențe de site-urile externe.
3. SQLite deduplică prin SHA-256 per lanț și mod. Se folosesc octeții PDF pentru importuri reale, respectiv lista paginilor și perioada pentru manifeste. Pentru imaginile fără perioadă se include și coperta la importul real. O modificare în interiorul unui catalog cu aceleași URL-uri și aceeași perioadă poate trece nedetectată.
4. După filtrarea prin metadate, paginile sunt clasificate la rezoluție redusă, apoi citite câte două. Coperțile cataloagelor cu mai mult de două pagini sunt excluse de la extragerea prețurilor. Dacă perioada lipsește, se încearcă identificarea ei pe copertă. Verificarea Zod respinge unități incompatibile și prețuri incoerente. Ofertele cu scor sub 0,85 rămân la verificare. O tranzacție persistă catalogul și produsele împreună.
5. Se aplică limite de dimensiune, maximum 100 de pagini și un prag de oprire de 60 de cereri sau 1 USD estimat per lanț și rulare. Costul este calculat după apel din consumul raportat și tarifele aproximative din vision.ts. Pragul nu reprezintă o garanție de facturare. Configurează limite și la furnizor.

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

Rulează `npm run test:live -- Lidl` pentru un lanț sau `npm run test:live` pentru toate cele șapte. Testul folosește adresele din registru și o bază nouă în memorie. Nu schimbă datele aplicației. Fără cheie încearcă descoperirea și decodarea primei pagini, apoi semnalează că nu s-au extras prețuri. Cu o cheie în mediu sau în .env.local, apelurile Vision pot genera costuri pentru fiecare lanț selectat.

Testul întoarce codul 0 numai dacă fiecare lanț solicitat importă fără erori cel puțin o ofertă publicată, valabilă azi, cu un preț redus și referință de pagină. Verifică manual exemplele afișate față de pagina sursă pentru a confirma produsul, cantitatea, prețul și perioada. Un import reușit nu garantează precizia citirii.
