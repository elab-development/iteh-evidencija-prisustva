# Evidencija prisustva

Početni Next.js projekat sa Reactom, TypeScriptom i Tailwind CSS-om.
Početna stranica učitava zaposlene i njihova odeljenja iz PostgreSQL baze preko
rute `GET /api/employees`. Oznake prisustva čuvaju se u memoriji stranice
i resetuju se pri osvežavanju.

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

Na http://localhost:3000 označite prisustvo jednog zaposlenog. Sa početnim
testnim podacima brojač prikazuje „Prisutno 1 od 3“. JSON listu možete proveriti
na http://localhost:3000/api/employees.

Posle izmene `db/schema.ts`, napravite migraciju komandom
`npm run db:generate -- --name opis_izmene`, proverite je komandom
`npm run db:check` i primenite komandom `npm run db:migrate`.
Sačuvajte SQL i prateće Drizzle metapodatke iz direktorijuma `drizzle/`.
