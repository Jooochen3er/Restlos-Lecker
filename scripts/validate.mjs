#!/usr/bin/env node
// Prüft die Rezeptdaten: Pflichtfelder, IDs, Mengenbilanz, Baby-Abzweig, Preise.
// Aufruf: node scripts/validate.mjs   (Exit-Code 1 bei Fehlern)
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];
const err = (w, m) => errors.push(`✖ ${w}: ${m}`);
const warn = (w, m) => warnings.push(`⚠ ${w}: ${m}`);

const plan = JSON.parse(readFileSync(join(root, 'data/plan.json'), 'utf8'));
for (const b of plan.basics || []) if (!b.id || !b.title || !b.text) err('plan.json/basics', 'Kniff ohne id, title oder text');
const sections = new Set(plan.sections);
const baseIds = new Set(plan.basePantry.map(b => b.id));
const TYPES = new Set(['veggie', 'fleisch', 'fisch']);
const LABELS = new Set(['Alltag', 'Highlight', 'Reste-Fest']);
const mealIds = new Set();
const totals = [];

for (const weekId of plan.weeks) {
  const file = join(root, 'data/weeks', `${weekId}.json`);
  if (!existsSync(file)) { err(weekId, 'Datei fehlt'); continue; }
  let w;
  try { w = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { err(weekId, 'JSON ungültig: ' + e.message); continue; }
  if (w.id !== weekId) err(weekId, `id "${w.id}" passt nicht zum Dateinamen`);
  for (const f of ['month', 'monthNum', 'week', 'title', 'intro', 'shopping', 'pantry', 'meals']) {
    if (w[f] === undefined) err(weekId, `Feld "${f}" fehlt`);
  }
  const items = new Map();
  for (const [kind, list] of [['shopping', w.shopping || []], ['pantry', w.pantry || []]]) {
    for (const it of list) {
      const where = `${weekId}/${kind}/${it.id}`;
      if (!it.id || !it.name || !it.qty) err(where, 'id, name oder qty fehlt');
      if (items.has(it.id)) err(where, 'doppelte id');
      if (typeof it.amount !== 'number' || it.amount <= 0) err(where, 'amount fehlt');
      if (!it.unit) err(where, 'unit fehlt');
      if (typeof it.price !== 'number' || it.price <= 0) err(where, 'price fehlt');
      if (!sections.has(it.section)) err(where, `unbekannte section "${it.section}"`);
      if (baseIds.has(it.id)) err(where, 'id kollidiert mit Grundvorrat');
      if (kind === 'shopping' && (it.section === 'Fleisch & Fisch' || ['haehnchen', 'lachs', 'fisch', 'seelachs', 'schenkel', 'hack'].includes(it.id))) {
        if (!it.veggie || !it.veggie.name || !it.veggie.hint) err(where, 'vegetarischer Ersatz (veggie) fehlt');
      }
      items.set(it.id, { ...it, kind, used: 0 });
    }
  }
  const meals = w.meals || [];
  const v2 = w.format === 2;
  if (v2) {
    if (meals.length !== 4) err(weekId, `${meals.length} statt 3 Gerichte + Reste-Tag`);
    meals.forEach((m, i) => {
      const where = `${weekId}/${m.id}`;
      if (!/^[a-z]{3}_w\d_/.test(m.id) || !m.id.startsWith(weekId + '_')) err(where, 'id muss mit der Wochen-id beginnen');
      if (m.label !== (i < 3 ? 'Alltag' : 'Reste-Fest')) err(where, i < 3 ? 'Gerichte 1–3 sind "Alltag"' : 'Gericht 4 ist der Reste-Tag ("Reste-Fest")');
      if (m.time > 45) err(where, `${m.time} Min. – höchstens 45 Min.`);
    });
    const meat = meals.slice(0, 3).filter(m => m.type !== 'veggie').length;
    if (meat > 1) err(weekId, `${meat} Gerichte mit Fleisch/Fisch – höchstens 1 pro Woche`);
    if (!meals.some(m => /suppe|topf|brühe|laksa|pasta|nudel|spaghetti|tagliatelle|linguine|orecchiette|penne|rigatoni|fusilli|gnocchi|e ceci|avgolemono|flädle/i.test(m.title))) warn(weekId, 'keine Suppe und keine Pasta in dieser Woche');
    const r = meals[3];
    if (r && !(r.ingredients || []).some(x => /rest|von tag|übrig/i.test(x.text))) err(`${weekId}/${r && r.id}`, 'Reste-Tag nutzt keine Reste (Zutat mit „Rest“ oder „von Tag …“ fehlt)');
  } else if (meals.length !== 5) err(weekId, `${meals.length} statt 5 Gerichte`);
  meals.forEach((m, i) => {
    const where = `${weekId}/${m.id || 'Gericht ' + (i + 1)}`;
    if (!v2 && m.id !== `${weekId}_${i + 1}`) err(where, `id muss "${weekId}_${i + 1}" sein (stabile IDs, Migration)`);
    if (mealIds.has(m.id)) err(where, 'doppelte Gericht-id');
    mealIds.add(m.id);
    if (m.day !== i + 1) err(where, `day ${m.day} statt ${i + 1}`);
    if (!LABELS.has(m.label)) err(where, `label "${m.label}" ungültig`);
    if (!TYPES.has(m.type)) err(where, `type "${m.type}" ungültig`);
    if (typeof m.time !== 'number') err(where, 'time (Minuten) fehlt');
    if (!m.title) err(where, 'title fehlt');
    if (!Array.isArray(m.steps) || m.steps.length < 3) err(where, 'mindestens 3 Schritte nötig');
    if (!m.kniff || m.kniff.length < 80) err(where, 'Kniff fehlt oder zu kurz (< 80 Zeichen)');
    if (!m.baby || m.baby.length < 40) err(where, 'Baby-Text fehlt oder zu kurz');
    if (typeof m.babyAfterStep !== 'number' || m.babyAfterStep < 0 || m.babyAfterStep > (m.steps || []).length) {
      err(where, 'babyAfterStep fehlt oder außerhalb der Schritte (0 = Baby kocht separat)');
    }
    if (!Array.isArray(m.allergens)) err(where, 'allergens (Liste) fehlt');
    for (const ing of m.ingredients || []) {
      if (!ing.text) err(where, 'Zutat ohne text');
      if (ing.use !== undefined) {
        const it = items.get(ing.use);
        if (!it) { err(where, `Zutat "${ing.text}" verweist auf unbekannte id "${ing.use}"`); continue; }
        if (typeof ing.amount !== 'number') { err(where, `Zutat "${ing.text}" ohne amount`); continue; }
        it.used += ing.amount;
      }
    }
  });
  let sum = 0;
  for (const it of items.values()) {
    const where = `${weekId}/${it.kind}/${it.id}`;
    if (it.kind === 'shopping') sum += it.price;
    if (it.used > it.amount + 1e-6) err(where, `verbraucht ${+it.used.toFixed(2)} ${it.unit}, gekauft nur ${it.amount}`);
    else if (it.used === 0) err(where, 'wird in keinem Rezept verwendet');
    else if (it.kind === 'shopping' && it.used < it.amount * 0.75) warn(where, `nur ${+it.used.toFixed(2)} von ${it.amount} ${it.unit} verplant (Rest?)`);
  }
  const bio = (w.shopping || []).reduce((s, i) => s + i.price * ((plan.bioFactor || {})[i.section] || 1.5), 0);
  const r = plan.priceRange || { low: 0.9, high: 1.15 };
  const span = x => `${Math.floor(x * r.low)}–${Math.ceil(x * r.high)} €`;
  totals.push(`${weekId.padEnd(7)} ca. ${span(sum).padEnd(9)} mit Bio ca. ${span(bio)}`);
}

// Das Datenpaket (data/bundle.json) muss zum aktuellen Stand der Wochen passen
try {
  const { buildBundle } = await import('./build-data.mjs');
  const bundleFile = join(root, 'data/bundle.json');
  if (!existsSync(bundleFile) || readFileSync(bundleFile, 'utf8') !== buildBundle()) {
    err('data/bundle.json', 'veraltet – bitte „node scripts/build-data.mjs“ ausführen (die GitHub Action macht das automatisch)');
  }
} catch (e) { err('data/bundle.json', 'konnte nicht geprüft werden: ' + e.message); }

console.log(totals.join('\n'));
if (warnings.length) console.log('\n' + warnings.join('\n'));
if (errors.length) {
  console.error('\n' + errors.join('\n') + `\n\n${errors.length} Fehler`);
  process.exit(1);
}
console.log(`\n✔ ${plan.weeks.length} Wochen geprüft, keine Fehler`);
