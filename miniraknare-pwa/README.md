# Miniräknare – skärande bearbetning (PWA, version 1)

## Installera på iPhone
1. Lägg mappen på en webbserver med **HTTPS** (t.ex. intern webbserver, GitHub Pages, Azure Static Web Apps). Offlineläget (service worker) kräver HTTPS.
2. Öppna adressen i **Safari** → **Dela** → **Lägg till på hemskärmen**.
3. Starta från hemskärmen: appen öppnas i helskärm och fungerar offline.

## Filer
| Fil | Innehåll |
|---|---|
| `index.html` | Struktur: display, M S F B G, 12 dynamiska + 18 fasta tangenter |
| `css/styles.css` | Utseende, iPhone-anpassning (dvh, safe areas), tryckeffekt |
| `js/threads.js` | Gängdata (M grov, M fin; förberett UNC/UNF/G/NPT/STI) |
| `js/formulas.js` | Formler för bearbetning (rena funktioner, enheter dokumenterade) |
| `js/engine.js` | Räknemotor utan `eval`, svensk talformatering, miniräknarläge |
| `js/modes.js` | Lägen, beräkningsdefinitioner, de 12 tangenternas funktioner, validering |
| `js/app.js` | UI: tangenttryck, guidad inmatning, display |
| `manifest.webmanifest`, `sw.js`, `icons/` | PWA: installation, offline, ikoner (platshållare) |
| `tests/run-tests.js` | 403 tester: formler, dimensionsanalys, alla knappar |

## Lägga till en beräkning
1. Formel i `js/formulas.js`.
2. Post i `CALCS` i `js/modes.js` (formel, indata, compute).
3. Lägg id:t på en plats (0–11) i lägets `keys`-lista.

## Lägga till gängor
Lägg till rader i `js/threads.js`. Sätt `implemented: true` för ett nytt system så blir det valbart med systemtangenten.

## Tester
```
npm i jsdom        # bara för UI-testerna
node tests/run-tests.js
```

## Användning i korthet
- Grå tangent = välj beräkning → formel visas → skriv värde → **ENTER** → nästa fält → resultat.
- Fält kan innehålla räkneuttryck, t.ex. `80+2`.
- **▲** = föregående fält, **⌫** = radera tecken, tryck på ett fält i displayen för att ändra det, svep i sidled på displayen = radera.
- **CE** rensar aktuellt fält, **C** rensar alla värden i läget.
- Värden delas mellan beräkningar i samma läge (t.ex. beräknat n fylls i automatiskt i vf).
- Logotypen är en CSS-platshållare. Byt mot officiell logotypfil från brand-portalen vid behov.
- Ikonerna är platshållare.
