# Evidencija prisustva

Početni Next.js projekat sa Reactom, TypeScriptom i Tailwind CSS-om.
Početna stranica učitava zaposlene i njihove termine iz PostgreSQL baze.
Evidentirano prisustvo ostaje sačuvano pri osvežavanju.

## Lokalno pokretanje

Koristite Node.js 22 i npm. Posle instalacije zavisnosti podesite lokalnu
PostgreSQL bazu prema uputstvu ispod.

```bash
npm install
```

## Lokalna PostgreSQL baza

Potreban je pokrenut Docker sa Compose dodatkom. Iz korena projekta kopirajte
primer konfiguracije i postavite lokalnu lozinku u polje `POSTGRES_PASSWORD`.

```bash
cp -n .env.example .env
nano .env
```

U lokalnom `.env` fajlu postavite `AUTH_JWT_SECRET` na novi slučajni ključ.
Možete ga generisati komandom:

```bash
openssl rand -base64 32
```

Kopirajte rezultat u `.env`, na primer `AUTH_JWT_SECRET=<generisani-kljuc>`.
Koristite lokalni `.env` samo na svom računaru i nikada ne šaljite taj ključ
na GitHub. `.env.example` namerno sadrži prazno polje. Aplikacija odbija da
potpisuje ili proverava sesije ako tajna nedostaje ili je kraća od 32 bajta.

Nastavite pokretanje baze:

```bash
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

## Prijava i korisnička sesija

Korisnik može da napravi nalog na `/register`, a zatim da se prijavi na `/login`.
Prilikom prijave server proverava scrypt hash iz baze i izdaje JWT sa potpisom
HS256. Token se čuva samo u `HttpOnly` cookie-ju `iteh_session`; JavaScript
stranice ne može da ga pročita. Cookie koristi `SameSite=Lax`, traje osam sati,
a `Secure` zastavicu uključuje u produkciji. Odjava briše cookie.

`GET /api/auth/me` vraća ID, ime, email i ulogu trenutnog korisnika, a
`POST /api/auth/logout` odjavljuje korisnika. Uloga se pri svakom čitanju sesije
uzima iz baze. Zajednički helper `getAuthenticatedUser()` iz `lib/auth.ts`
pripremljen je za korišćenje u poslovnim API rutama.

Trenutno autentifikacija utvrđuje identitet, ali poslovne API rute za evidenciju,
raspored i zaposlene još ne proveravaju sesiju niti dozvole. Zato aplikaciju ne
izlažite javno kao zaštićen sistem dok se te provere ne dodaju u sledećoj fazi.

Posle izmene `db/schema.ts`, napravite migraciju komandom
`npm run db:generate -- --name opis_izmene`, proverite je komandom
`npm run db:check` i primenite komandom `npm run db:migrate`.
Sačuvajte SQL i prateće Drizzle metapodatke iz direktorijuma `drizzle/`.
