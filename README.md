# Restlos Lecker – Familienküche

Einmal einkaufen, drei schnelle Rezepte plus Reste-Tag: saisonale Wochenpläne für das ganze Jahr (48 Wochen), gerechnet für 2 Erwachsene plus Kind. Mit Einkaufsliste, Kostenschätzung, Kinderportion, Küchen-Kniffen, Portionsrechner, vegetarischer Variante, Allergie-Hinweisen, Erinnerungen und dunklem Design. Läuft als installierbare Web-App (PWA) auf GitHub Pages, auch offline.

## Ordnerstruktur

```
index.html            App-Gerüst
css/app.css           Design (Farben aus dem Logo, Roboto Slab für Überschriften)
js/app.js             Logik
sw.js                 Service Worker (offline)
manifest.json         PWA-Manifest
data/plan.json        Grundvorrat, Abteilungen, Reihenfolge der Wochen
data/weeks/*.json     Eine Datei pro Woche (Einkauf, Vorrat, 5 Rezepte)
icons/, fonts/, vendor/   Bilder, Schrift, SortableJS – alles lokal, keine CDN
scripts/validate.mjs  Prüft die Rezeptdaten
.github/workflows/    Führt die Prüfung bei jedem Push automatisch aus
```

## Veröffentlichen

1. Alle Dateien dieses Ordners ins Repository kopieren (vorhandene `index.html`, `sw.js` und `manifest.json` überschreiben).
2. Die alten Dateien `icon.png`, `icon-192.png` und `icon.svg` löschen – sie werden nicht mehr gebraucht.
3. Committen und pushen. GitHub Pages liefert die neue Version aus; installierte Apps aktualisieren sich beim nächsten Öffnen.

Bewertungen, „gekocht“ und die Reihenfolge der Rezepte aus der alten Hello-Home-Kochbox werden beim ersten Start automatisch übernommen.

## Lokal testen

Die App lädt ihre Rezepte per `fetch`, darum funktioniert ein Doppelklick auf `index.html` nicht. Stattdessen im Ordner:

```
python3 -m http.server 8000
```

und `http://localhost:8000` öffnen.

## Rezepte bearbeiten

Jede Woche ist eine JSON-Datei in `data/weeks/`. Wichtige Felder:

- `shopping` / `pantry`: Was gekauft wird, mit `amount` + `unit` (Menge zum Nachrechnen), `price` und `section` (Abteilung im Laden). Optional `store` (Lagerhinweis, z. B. einfrieren) und `tip` (Spartipp).
- `price` ist nur die Rechenbasis und wird nicht angezeigt. Die App zeigt pro Woche eine grobe Spanne (`priceRange` in `plan.json`) und eine Bio-Spanne (Aufschläge je Abteilung unter `bioFactor`).
- `meals[].ingredients`: `use` + `amount` verweisen auf einen Einkauf. Daraus prüft das Skript, ob die Mengen aufgehen. `notForBaby: true` markiert Zutaten blau.
- `meals[].babyAfterStep`: Nach welchem Schritt die Baby-Portion abgenommen wird (0 = Baby kocht separat).
- `meals[].id` bleibt immer `woche_1` bis `woche_5` – daran hängen Bewertungen und „gekocht“.
- `shopping[].veggie`: vegetarischer Ersatz für Fleisch und Fisch (`name`, `qty`, `price`, `section`, `hint`, optional `fromBase`, `notForBaby`, `allergens`). Pflicht für alles aus „Fleisch & Fisch“.
- `meals[].allergens`: Liste aus `gluten`, `milch`, `ei`, `nuesse`, `erdnuss`, `sesam`, `fisch`, `soja`, `sellerie`, `senf`.
- `shopping[].store`: Lagerhinweis. Steht darin „einfrieren“ oder „Tag N abends“, erzeugt die App daraus automatisch Erinnerungen.
- `plan.json` → `basics`: die Grundlagen-Kniffe im Kniff-Lexikon.

Die App lädt nicht die einzelnen Wochen, sondern ein gebündeltes Datenpaket `data/bundle.json` (eine Datei statt 49 – deutlich schnellerer Start). Nach jeder Änderung an `data/` muss es neu gebaut werden:

```
node scripts/build-data.mjs
```

Das übernimmt die GitHub Action automatisch, sobald `.github/workflows/rezepte-pruefen.yml` im Repository liegt: Sie baut das Paket, prüft alles und speichert es selbst. Prüfen geht auch von Hand (oder automatisch über GitHub Actions):

```
node scripts/validate.mjs
```

Das Skript meldet z. B. „verbraucht 8 Möhren, gekauft nur 4“, Zutaten ohne Verwendung, fehlende Kniffe oder Baby-Hinweise und Wochen, die im Service Worker fehlen.

**Neue Woche hinzufügen:** Datei in `data/weeks/` anlegen, die ID in `data/plan.json` unter `weeks` (Kalenderreihenfolge) eintragen und das Datenpaket neu bauen.

## Updates

Der Service Worker startet die App sofort aus dem Speicher und sieht gleichzeitig im Hintergrund nach Neuem. Gibt es geänderte Rezepte oder eine neue App-Version, erscheint unten der Hinweis „Neu laden“. `VERSION` in `sw.js` muss nur erhöht werden, wenn neue Dateien dazukommen.

## Lizenzen

- Roboto Slab: Apache License 2.0 (siehe `fonts/`)
- SortableJS: MIT

## Umbau auf 3 Rezepte + Reste-Tag (ab Version 6)

Wochen im neuen Format haben in ihrer Datei `"format": 2` und genau vier Gerichte: drei Alltagsrezepte (`label: "Alltag"`) und einen Reste-Tag (`label: "Reste-Fest"`). Regeln, die `scripts/validate.mjs` prüft:

- höchstens 45 Minuten pro Gericht
- höchstens ein Gericht mit Fleisch oder Fisch pro Woche (Reste-Tag ausgenommen)
- der Reste-Tag nutzt Reste (eine Zutat mit „Rest“ oder „von Tag …“)
- Warnung, wenn es weder Suppe noch Pasta gibt

Bleibende Rezepte behalten ihre bisherige id, damit Notizen und Bewertungen daran hängen bleiben. Neue Rezepte bekommen ids wie `dez_w1_n2`. Wochen ohne `format: 2` zeigt die App mit dem Hinweis „Diese Woche wird gerade umgebaut“.

Im Kniff-Lexikon gibt es die Rubrik „Ruhlman“ mit 20 Grundtechniken nach Michael Ruhlmans „Ruhlman’s Twenty“ (in `data/plan.json` unter `ruhlman`).
