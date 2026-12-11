# Evidencija prisustva

Početni Next.js projekat sa Reactom, TypeScriptom i Tailwind CSS-om.
Označavanje prisustva koristi probne podatke i lokalno stanje komponente.
Osvežavanje stranice briše izmene.

## Lokalno pokretanje u Ubuntu WSL-u

Koristite Node.js 22 i npm sa pristupom npm registru.

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

Otvorite http://localhost:3000 i označite prisustvo jednog zaposlenog.
Brojač treba da prikaže „Prisutno 1 od 3“. Uklanjanjem oznake vraća se na nulu.

## Lokalna PostgreSQL baza

Potreban je pokrenut Docker sa Compose dodatkom. Iz korena projekta kopirajte
primer konfiguracije i postavite lokalnu lozinku u polje `POSTGRES_PASSWORD`.

```bash
cp -n .env.example .env
nano .env
docker compose up -d --wait db
npm run db:migrate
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
Početna stranica i dalje koristi probne podatke u memoriji.

Posle izmene `db/schema.ts`, napravite migraciju komandom
`npm run db:generate -- --name opis_izmene`, proverite je komandom
`npm run db:check` i primenite komandom `npm run db:migrate`.
Sačuvajte SQL i prateće Drizzle metapodatke iz direktorijuma `drizzle/`.
