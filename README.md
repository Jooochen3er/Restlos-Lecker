# Restlos Lecker – Familienküche

Einmal einkaufen, fünf Abende kochen: saisonale Wochenpläne (November bis Februar) für 2 Erwachsene und ein Baby von 10–12 Monaten. Mit Einkaufsliste, Kostenschätzung, Baby-Abzweig und Küchen-Kniffen. Läuft als installierbare Web-App (PWA) auf GitHub Pages, auch offline.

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

Vor dem Pushen (oder automatisch über GitHub Actions):

```
node scripts/validate.mjs
```

Das Skript meldet z. B. „verbraucht 8 Möhren, gekauft nur 4“, Zutaten ohne Verwendung, fehlende Kniffe oder Baby-Hinweise und Wochen, die im Service Worker fehlen.

**Neue Woche hinzufügen:** Datei in `data/weeks/` anlegen, die ID in `data/plan.json` unter `weeks` und in `sw.js` unter `WEEKS` eintragen, `VERSION` in `sw.js` erhöhen.

## Updates

Der Service Worker lädt immer zuerst aus dem Netz und fällt nur offline auf den Cache zurück. Änderungen an Rezepten oder Code sind deshalb sofort sichtbar. `VERSION` in `sw.js` muss nur erhöht werden, wenn neue Dateien dazukommen.

## Lizenzen

- Roboto Slab: Apache License 2.0 (siehe `fonts/`)
- SortableJS: MIT
