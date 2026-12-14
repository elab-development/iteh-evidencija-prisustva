# Evidencija prisustva

Početni Next.js projekat sa Reactom, TypeScriptom i Tailwind CSS-om.
Početna stranica učitava zaposlene i njihove termine iz PostgreSQL baze.
Evidentirano prisustvo ostaje sačuvano pri osvežavanju.

## Lokalno pokretanje u Ubuntu WSL-u

Koristite Node.js 22 i npm sa pristupom npm registru. Posle instalacije
zavisnosti podesite lokalnu PostgreSQL bazu prema uputstvu ispod.

```bash
npm install
```

## Lokalna PostgreSQL baza

Potreban je pokrenut Docker sa Compose dodatkom. Iz korena projekta kopirajte
primer konfiguracije i postavite lokalnu lozinku u polje `POSTGRES_PASSWORD`.

```bash
cp -n .env.example .env
nano .env
docker compose up -d --wait db
npm run db:migrate
npm run db:seed
docker compose ps db
docker compose exec db psql -U evidencija -d evidencija_prisustva -c '\dt public.*'
```

Ako Docker u Ubuntu-u koristite sa `sudo`, dodajte ga ispred komandi
`docker compose`. Ako promenite korisnika ili naziv baze u `.env`, koristite
iste vrednosti u komandi `psql`. Baza je dostupna na `127.0.0.1:5433` po
podrazumevanoj postavci. PostgreSQL 17 čuva podatke u imenovanom Docker volumenu.
Promenljive `POSTGRES_*` služe za početno podešavanje praznog volumena.

Početna migracija kreira tabele za korisnike, uloge, odeljenja, aktivnosti,
termine u rasporedu i prisustvo. Svaki termin pripada zaposlenom i aktivnosti.
Za termin se može evidentirati jedan status prisustva.
Skripta `db:seed` dodaje tri testna zaposlena, odeljenja i aktivnosti.
Možete je pokrenuti ponovo. Postojeći redovi sa istim jedinstvenim ključevima
ostaju sačuvani.

```bash
npm run build
npm run dev
```

Na http://localhost:3000 izaberite termin aktivnosti i kliknite **Prisutan**
ili **Odsutan** pored zaposlenog. Sačekajte potvrdu čuvanja i osvežite stranicu.
Izabrani termin i sačuvana oznaka biće ponovo prikazani.

`GET /api/attendance?scheduleEntryId=<uuid>` vraća učesnike termina koji je
određen aktivnošću, početkom i krajem. `PUT /api/attendance` prima JSON sa
poljima `scheduleEntryId` (ID rasporeda konkretnog zaposlenog) i `status`
(`present` ili `absent`) i upisuje ili menja status. JSON greške se vraćaju sa
statusima 400 za neispravne podatke, 404 za nepoznat termin i 500 za neuspeh baze.
Ruta za upis je namenjena lokalnom razvoju. Pre javnog izlaganja potrebni su
autentifikacija i provera dozvola za pristup evidenciji.

Posle izmene `db/schema.ts`, napravite migraciju komandom
`npm run db:generate -- --name opis_izmene`, proverite je komandom
`npm run db:check` i primenite komandom `npm run db:migrate`.
Sačuvajte SQL i prateće Drizzle metapodatke iz direktorijuma `drizzle/`.
