# Blindsmagning

En hjemmeside til blindsmagning af vin med point efter rettenøglen fra Det Åbne Danmarksmesterskab i Blindsmagning ([dmblindsmagning.dk](https://www.dmblindsmagning.dk/om-konkurrencen)).

- Værten opretter en smagning og får en **smagningskode** og en **værtskode**.
- Deltagerne åbner siden på deres egen telefon, skriver smagningskoden (eller scanner QR-koden) og vælger deres navn. De skal ikke have en konto.
- Alle udfylder deres bud på alle vine og trykker “Aflevér alle bud”. Værten kan selv spille med.
- Ingen kan se de andres bud. Værten kan først se dem, når budrunden er lukket. Det håndhæves af databasereglerne i `firestore.rules`.
- Værten indtaster facit og retter svarene, mens deltagerne venter. Derefter viser værten vinene én ad gangen. Hver deltager ser kun sine egne svar og point. Stillingen vises til sidst.

## Filer

| Fil | Indhold |
|---|---|
| `docs/index.html`, `docs/app.js` | Selve siden |
| `docs/data.js` | Lande, regioner, druer, årgange, typebetegnelser og pointnøglen |
| `docs/config.js` | Firebase-konfigurationen (skal udfyldes) |
| `firestore.rules` | Databasens adgangsregler |
| `firebase.json` | Til lokal test med Firebase-emulatoren |

## Opsætning af Firebase (én gang, ca. 10 minutter)

1. Gå til [console.firebase.google.com](https://console.firebase.google.com) og log ind med din Google-konto.
2. **Opret projekt** → giv det et navn, fx `blindsmagning`. Google Analytics kan slås fra.
3. **Build → Authentication → Kom i gang → Sign-in method → Anonymous → Slå til → Gem.**
4. **Build → Firestore Database → Opret database** → vælg en placering i Europa (fx `eur3` eller `europe-west1`) → start i **production mode**.
5. Under **Firestore Database → Regler**: slet det, der står, indsæt hele indholdet af `firestore.rules` og tryk **Udgiv**.
6. **Projektindstillinger** (tandhjulet) → **Dine apps** → web-ikonet `</>` → giv appen et navn → **Registrer app**. Firebase viser nu et `firebaseConfig = { ... }`. Kopiér værdierne ind i `docs/config.js` (eller send dem til Claude).

Værdierne i `config.js` er ikke hemmelige. De fortæller kun siden, hvilket projekt den skal bruge. Adgangen styres af reglerne.

## Udgivelse

Siden ligger på GitHub Pages: **https://jespergottlieb.github.io/blindsmagning/**. Den bygges automatisk fra mappen `docs/` på grenen `main`, hver gang den ændres.

## Lokal test

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-blind
# i et andet vindue:
cd docs && python3 -m http.server 8766
# åbn http://localhost:8766/?emu  (config.js skal have projectId 'demo-blind' og en vilkårlig apiKey)
```
