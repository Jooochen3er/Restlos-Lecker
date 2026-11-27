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
      items.set(it.id, { ...it, kind, used: 0 });
    }
  }
  const meals = w.meals || [];
  if (meals.length !== 5) err(weekId, `${meals.length} statt 5 Gerichte`);
  meals.forEach((m, i) => {
    const where = `${weekId}/${m.id || 'Gericht ' + (i + 1)}`;
    if (m.id !== `${weekId}_${i + 1}`) err(where, `id muss "${weekId}_${i + 1}" sein (stabile IDs, Migration)`);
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

// Offline-Liste im Service Worker muss alle Wochen enthalten
const swFile = join(root, 'sw.js');
if (existsSync(swFile)) {
  const swSrc = readFileSync(swFile, 'utf8');
  for (const weekId of plan.weeks) {
    if (!swSrc.includes(`'${weekId}'`)) err('sw.js', `Woche "${weekId}" fehlt in WEEKS – sie wäre offline nicht verfügbar`);
  }
}

console.log(totals.join('\n'));
if (warnings.length) console.log('\n' + warnings.join('\n'));
if (errors.length) {
  console.error('\n' + errors.join('\n') + `\n\n${errors.length} Fehler`);
  process.exit(1);
}
console.log(`\n✔ ${plan.weeks.length} Wochen geprüft, keine Fehler`);
