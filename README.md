# Evidencija prisustva

## Administratorski panel

Posle prijave administratoru je u zaglavlju dostupan link **Administracija**.
Na stranici `/admin` mogu se pregledati zaposleni i statistika, dodati i
urediti odeljenja i aktivnosti i promeniti odeljenje zaposlenog. Izmene se
čuvaju u PostgreSQL-u, uz postojeće veze termina i evidencije prisustva.
Administratorski panel nema operacije brisanja.

Za ručnu proveru isključivo u lokalnoj razvojnoj bazi, posle migracija pokreni
`npm run db:local-admin` direktno u Ubuntu terminalu. Skripta kreira novi
nalog sa jedinstvenom adresom na domenu `example.invalid` i prikaže slučajno
generisanu lozinku samo u tvom terminalu. PostgreSQL čuva scrypt hash. Prijavi
se na http://localhost:3000/login, otvori **Administracija** i probaj izmene.
Posle osvežavanja proveri da su sačuvane. Zatim se odjavi i probaj direktan
pristup `/admin` kao zaposleni i kao menadžer. Link i panel su dostupni
samo administratoru. Nemoj deliti generisanu lozinku niti kopirati izlaz
skripte u repozitorijum.

`GET /api/admin` vraća pregled i statistiku.
`POST /api/admin/departments` i `POST /api/admin/activities` dodaju zapise.
`PATCH /api/admin/departments/:id` i `PATCH /api/admin/activities/:id` ih
uređuju. `PATCH /api/admin/employees/:id` prima `departmentId`.
Server za svaki zahtev proverava JWT sesiju i trenutnu ulogu iz baze. Za
izmene proverava i poreklo zahteva preko postojeće CSRF provere.

Veb aplikacija za evidenciju prisustva zaposlenih izgrađena uz Next.js,
React, TypeScript, Tailwind CSS, PostgreSQL i Drizzle ORM. Zaposleni mogu da
pregledaju svoju evidenciju, a menadžeri i administratori vide podatke u okviru
svojih dozvola.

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

Na http://localhost:3000 prijavite se postojećim nalogom. Stranica
[/attendance](http://localhost:3000/attendance) prikazuje evidenciju dostupnu
ulozi prijavljenog korisnika, a [/calendar](http://localhost:3000/calendar)
prikazuje nedeljni raspored aktivnosti. Vremena se prikazuju u zoni
`Europe/Belgrade`.

## Pregled i izmena evidencije

Stranica `/attendance` šalje filtere imena, odeljenja, aktivnosti, datuma i
statusa endpointu `GET /api/attendance/records`. Filteri mogu da se kombinuju.
API obrađuje datumske granice u vremenskoj zoni `Europe/Belgrade` i vraća samo
redove koje prijavljeni korisnik sme da vidi. Odgovor sadrži ime, odeljenje,
aktivnost, termin i status; ne sadrži email, hash lozinke ni druge poverljive
podatke.

Uloge imaju sledeća prava nad evidencijom:

- **Zaposleni** vidi samo svoje raspoređene termine i može da menja svoje oznake.
- **Menadžer** vidi i menja zapise zaposlenih iz svog odeljenja.
- **Administrator** vidi i menja kompletnu evidenciju.

`GET /api/attendance?scheduleEntryId=<uuid>` vraća dozvoljene učesnike
izabranog termina. `PUT /api/attendance` prima `scheduleEntryId` i status
`present`, `absent` ili `excused`. `DELETE /api/attendance` uklanja oznaku i
vraća zapis u stanje „Nije evidentirano“. Upis koristi jedinstveno ograničenje
baze i upsert, pa ne može napraviti duplu oznaku za isti termin.

Neprijavljeni zahtevi dobijaju HTTP 401, a korisnici bez odgovarajuće dozvole
HTTP 403. Neispravni filteri ili zahtevi vraćaju HTTP 400, nepostojeći termini
HTTP 404, a greške baze HTTP 500; svi odgovori grešaka su JSON.

Za proveru stranice potreban je lokalni PostgreSQL sa migracijama i rasporedom
iz postojeće `db:seed` skripte. Prijavljeni testni nalozi moraju imati ulogu u
bazi; registracija novih naloga ih po pravilu kreira kao zaposlene u odeljenju
„Nedodeljeno“. Za proveru menadžera ili administratora lokalno dodeli postojeću
ulogu i odeljenje nalogu u svojoj bazi. Nemoj dodavati lozinke ni JWT ključeve
u repozitorijum.

## Prijava i korisnička sesija

Korisnik može da napravi nalog na `/register`, a zatim da se prijavi na `/login`.
Prilikom prijave server proverava scrypt hash iz baze i izdaje JWT sa potpisom
HS256. Token se čuva samo u `HttpOnly` cookie-ju `iteh_session`; JavaScript
stranice ne može da ga pročita. Cookie koristi `SameSite=Lax`, traje osam sati,
a `Secure` zastavicu uključuje u produkciji. Odjava briše cookie.

`GET /api/auth/me` vraća ID, ime, email i ulogu trenutnog korisnika, a
`POST /api/auth/logout` odjavljuje korisnika. Uloga se pri svakom čitanju sesije
uzima iz baze. Nevažeći, izmenjeni i istekli tokeni ne daju korisničku sesiju.
API odgovori nikada ne vraćaju hash lozinke niti JWT tajnu.

## Prava pristupa i zaštita API-ja

Prijava potvrđuje identitet: server proverava lozinku i izdaje potpisani JWT u
`HttpOnly` cookie-ju. Autorizacija zatim proverava ulogu i opseg podataka na
svakom API zahtevu; sakrivanje dugmeta u korisničkom interfejsu nije kontrola
pristupa. Registracija i prijava ostaju javne, a registracija uvek kreira nalog
sa ulogom **zaposleni** i odeljenjem „Nedodeljeno“ bez obzira na poslata polja.

| Uloga | Podaci i dozvole |
| --- | --- |
| **Zaposleni** | Vidi sopstvene podatke o zaposlenju, termine i evidenciju; može da menja samo sopstvene oznake prisustva. Ne može da upravlja rasporedom. |
| **Menadžer** | Vidi zaposlene, termine i evidenciju samo iz svog odeljenja; može da upravlja terminima i oznakama prisustva u tom odeljenju. |
| **Administrator** | Vidi zaposlene, termine i evidenciju svih odeljenja i može da upravlja terminima i oznakama prisustva. |

Server izvodi ulogu i odeljenje iz baze za trenutno prijavljen nalog. Ne prihvata
ulogu, korisnički ID ili odeljenje iz zahteva kao dokaz dozvole. Zahtevi bez
važeće sesije dobijaju HTTP 401, a nedozvoljeni zahtevi HTTP 403 ili 404 kada
odgovor ne treba da otkrije postojanje resursa. Mutacije rasporeda i prisustva
proveravaju `Origin` (ili `Referer` ako `Origin` nedostaje) i odbijaju
cross-site zahteve, kao dodatnu CSRF zaštitu uz `SameSite=Lax` cookie.

Zaštićene poslovne API rute:

- `GET /api/employees` vraća samo zaposlene u opsegu trenutne uloge.
- `GET /api/schedule` vraća termine u opsegu uloge i izabranog perioda.
- `GET /api/schedule/options` vraća dozvoljen izbor zaposlenih i aktivnosti;
  samo menadžer i administrator mogu da menjaju termine.
- `POST`, `PUT` i `DELETE /api/schedule` menjaju raspored samo menadžeru za
  njegovo odeljenje ili administratoru za sva odeljenja.
- `GET /api/attendance` i `GET /api/attendance/records` vraćaju samo evidenciju
  u opsegu uloge. `PUT` i `DELETE /api/attendance` menjaju samo sopstveni zapis
  zaposlenog, zapise odeljenja menadžera ili zapise svih zaposlenih
  administratora.
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` i
  `GET /api/auth/me` služe registraciji i sesiji. Registracija i prijava su javne;
  `me` vraća samo trenutno prijavljenog korisnika.

Filteri, ID-jevi i podaci iz tela zahteva ne mogu proširiti opseg dozvoljen
ulogom. Odgovori poslovnih API-ja vraćaju samo neophodna polja, bez lozinki,
hash-eva ili tajne za potpisivanje JWT-a.

## Upravljanje terminima u kalendaru

Na stranici `/calendar` menadžer može da upravlja terminima zaposlenih iz svog
odeljenja, a administrator terminima svih zaposlenih. Zaposleni mogu da vide
samo sopstvene termine. Neprijavljeni korisnici ne mogu da čitaju niti menjaju
raspored. Ove dozvole proverava server za svaki API zahtev; izbor zaposlenih u
formi takođe je ograničen na dozvoljeni opseg.

Klikom na blok otvaraju se detalji događaja. Ako isti događaj ima više
zaposlenih, izmene se primenjuju na izabranog zaposlenog, jer baza čuva poseban
red termina po zaposlenom. Forma datuma i vremena koristi zonu
`Europe/Belgrade`; API čuva vreme kao timestamptz u PostgreSQL-u.

API rute za kalendar:

- `GET /api/schedule` vraća termine dostupne ulozi korisnika.
- `GET /api/schedule/export` preuzima ICS fajl sa svim terminima dostupnim ulozi korisnika.
- `GET /api/schedule/options` vraća dozvoljeni izbor zaposlenih i aktivnosti.
- `POST /api/schedule` dodaje termin.
- `PUT /api/schedule` menja termin naveden poljem `id`.
- `DELETE /api/schedule` briše termin naveden poljem `id`.

Vremenski intervali za istog zaposlenog ne smeju da se preklapaju. API odbija
promenu ili brisanje termina sa evidentiranim prisustvom, da bi sačuvao vezu i
istoriju prisustva. Za upravljanje terminima nije potrebna migracija baze.

`GET /api/schedule/export` preuzima dozvoljene termine kao iCalendar `.ics`
fajl. Svaki događaj koristi ID termina kao stabilan UID, opis aktivnosti i UTC
vremena (`Z` format); kalendar nosi oznaku vremenske zone `Europe/Belgrade`.
Ako korisnik nema dozvoljene termine, dobija validan prazan kalendar. API ne
prima identifikator zaposlenog, pa parametri zahteva ne mogu proširiti dozvoljeni
opseg izvoza.

Dugme **Izvezi kalendar** preuzima `.ics` fajl za sve termine koje korisnik sme
da vidi: zaposleni svoje, menadžer termine svog odeljenja, a administrator sve
termine. Izvoz koristi podatke iz PostgreSQL-a, stabilan UID za svaki termin i
UTC datume sa vremenskom oznakom `Europe/Belgrade`, pa uvezeni događaji zadržavaju
tačan trenutak i pravilno se prikazuju u vremenskoj zoni kalendarskog klijenta.
Kada nema dozvoljenih termina, preuzima se prazan, ali ispravan ICS kalendar.

Posle izmene `db/schema.ts`, napravite migraciju komandom
`npm run db:generate -- --name opis_izmene`, proverite je komandom
`npm run db:check` i primenite komandom `npm run db:migrate`.
Sačuvajte SQL i prateće Drizzle metapodatke iz direktorijuma `drizzle/`.
