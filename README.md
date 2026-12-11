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
