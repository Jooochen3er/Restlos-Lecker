/* Restlos Lecker – Familienküche
 * Daten: data/plan.json (Grundvorrat, Kniff-Grundlagen, Wochenliste) und data/weeks/*.json.
 * Zustand: ein einziger Schlüssel im localStorage (Name „wochentopf.v2“ bleibt aus Kompatibilitätsgründen).
 */
'use strict';

const STORE_KEY = 'wochentopf.v2';
const APP_VERSION = '6.0.0';
const BASE_PERSONS = 2;
const TAGS = ['😋 Geschmacks-Hit', '🧘 Entspannt gekocht', '⚡ Ruckzuck fertig', '👶 Baby-Liebling'];
const NOTE_FLAGS = ['👶 Fürs Baby zu hart', '👶 Fürs Baby zu groß', '🍽️ Menge zu knapp', '🍽️ Menge zu viel', '⏱️ Dauert länger', '🧂 Zu fad', '🌶️ Zu kräftig', '❓ Schritt unklar'];
const MONTH_LONG = { 1: 'Januar', 2: 'Februar', 3: 'März', 4: 'April', 5: 'Mai', 6: 'Juni', 7: 'Juli', 8: 'August', 9: 'September', 10: 'Oktober', 11: 'November', 12: 'Dezember' };
const TYPE = { veggie: ['🥕', 'Veggie'], fleisch: ['🥩', 'Fleisch'], fisch: ['🐟', 'Fisch'] };
const STAGES = {
  'none': { short: 'Baby aus', label: 'Aus' },
  '6-9': { short: 'Baby 6–9 M.', label: 'Baby 6–9 Monate', branch: 'Jetzt die Baby-Portion abnehmen. Ab hier wird gewürzt.', avoid: 'nicht fürs Baby',
    note: 'Für 6–9 Monate: alles sehr weich garen und fein pürieren oder mit der Gabel zerdrücken. Fingerfood nur in weichen, fingerlangen Stücken, die sich zwischen zwei Fingern zerdrücken lassen. Neue Lebensmittel einzeln und nach und nach einführen.' },
  '10-12': { short: 'Baby 10–12 M.', label: 'Baby 10–12 Monate', branch: 'Jetzt die Baby-Portion abnehmen. Ab hier wird gewürzt.', avoid: 'nicht fürs Baby',
    note: 'Faustregel: Gemüse fürs Baby so weich garen, dass es sich zwischen Daumen und Zeigefinger zerdrücken lässt. Gemüse „mit Biss“ aus Pfanne oder Wok ist meist noch zu hart – lieber länger garen, klein schneiden oder zerdrücken.' },
  '1-3': { short: 'Kind 1–3 J.', label: 'Kleinkind 1–3 Jahre', branch: 'Jetzt die Kinderportion abnehmen, bevor nachgesalzen wird.', avoid: 'sparsam fürs Kind',
    note: 'Ab 1 Jahr isst das Kind mit – aber wenig gesalzen: die Kinderportion vor dem Nachwürzen abnehmen. Honig ist jetzt erlaubt. Ganze Nüsse sowie harte, runde Stücke (Trauben, Kirschtomaten) bis etwa 4 Jahre klein schneiden oder meiden.' }
};
const ALLERGENS = {
  gluten: ['Gluten', 'Glutenfreie Nudeln, Reis, Polenta, Hirse oder Kartoffeln nehmen; Mehl durch Maisstärke ersetzen. Auch Sojasauce enthält oft Weizen.'],
  milch: ['Milch', 'Butter durch Öl, Milch durch Hafer- oder Sojadrink ersetzen, Käse weglassen; Joghurt gibt es auf Hafer- oder Sojabasis.'],
  ei: ['Ei', 'In Bratlingen und Teigen 1 Ei durch 1 EL Speisestärke mit 3 EL Wasser ersetzen; Spiegel- und Rührei weglassen.'],
  nuesse: ['Nüsse', 'Nüsse weglassen oder durch Sonnenblumen- bzw. Kürbiskerne ersetzen.'],
  erdnuss: ['Erdnuss', 'Erdnussmus durch Sonnenblumenkernmus ersetzen.'],
  sesam: ['Sesam', 'Sesam und Tahini weglassen.'],
  fisch: ['Fisch', 'Fisch durch Tofu oder Hähnchen ersetzen (vegetarischen Modus nutzen).'],
  soja: ['Soja', 'Sojasauce durch etwas Salz und Zitrone ersetzen, Tofu durch Kichererbsen.'],
  sellerie: ['Sellerie', 'Sellerie weglassen. Achtung: Auch Gemüsebrühe enthält oft Sellerie – Zutatenliste prüfen.'],
  senf: ['Senf', 'Senf weglassen und stattdessen mit etwas Zitrone abschmecken.']
};

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function vibe(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* egal */ } }

/* ---------- Zustand ---------- */
function defaultSettings() { return { persons: 2, babyStage: '10-12', lastStage: '10-12', veggie: false, allergies: [], theme: 'system' }; }
function defaultState() {
  return { v: 2, selectedWeek: null, selectedFor: null, ratings: {}, cooked: {}, order: {}, steps: {}, checked: {}, pantry: {}, base: {},
    reminders: {}, learned: {}, notes: {}, settings: defaultSettings() };
}

function migrateLegacy(s) {
  try {
    const ls = window.localStorage;
    let found = false;
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i);
      let m;
      if ((m = k.match(/^hh_rating_(.+)_(\d+)$/))) {
        const r = JSON.parse(ls.getItem(k));
        if (r && (r.stars || (r.tags && r.tags.length))) { s.ratings[`${m[1]}_${+m[2] + 1}`] = { stars: r.stars || 0, tags: r.tags || [] }; found = true; }
      } else if ((m = k.match(/^hh_cooked_(.+)$/))) {
        const c = JSON.parse(ls.getItem(k)) || {};
        Object.keys(c).forEach(idx => { if (c[idx]) { s.cooked[`${m[1]}_${+idx + 1}`] = true; found = true; } });
      } else if ((m = k.match(/^hh_order_(.+)$/))) {
        const o = JSON.parse(ls.getItem(k));
        if (Array.isArray(o)) { s.order[m[1]] = o.map(x => `${m[1]}_${+x + 1}`); found = true; }
      }
    }
    const bm = ls.getItem('hh_baby_mode');
    if (bm !== null) s.babyMode = bm !== 'false';
    if (found) s.migrated = 'neu';
  } catch (e) { /* alte Daten unlesbar */ }
}

function normalizeState(s) {
  const st = Object.assign(defaultState(), s);
  st.settings = Object.assign(defaultSettings(), s.settings || {});
  if (!s.settings && s.babyMode === false) st.settings.babyStage = 'none';
  delete st.babyMode;
  if (!STAGES[st.settings.babyStage]) st.settings.babyStage = '10-12';
  return st;
}
function loadState() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; }
  if (!s) { s = defaultState(); migrateLegacy(s); }
  return normalizeState(s);
}
let state = loadState();
const S = () => state.settings;
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('Speichern nicht möglich – ist der Speicher voll?'); }
}
const babyOn = () => S().babyStage !== 'none';
const stage = () => STAGES[S().babyStage];
const factor = () => S().persons / BASE_PERSONS;

/* ---------- Daten ---------- */
let plan = null;
let weeks = [];
const weekById = {};
const mealIndex = {};
let nowWeek = null;
let currentView = 'rezepte';
const openMeals = new Set();
let baseOpen = false;

async function loadData() {
  // Eine Datei statt 49: das Datenpaket wird per GitHub Action aus data/weeks/*.json gebaut.
  try {
    const res = await fetch('data/bundle.json');
    if (!res.ok) throw new Error('bundle');
    const b = await res.json();
    plan = b.plan;
    weeks = b.weeks;
  } catch (e) {
    const res = await fetch('data/plan.json');
    if (!res.ok) throw new Error('plan');
    plan = await res.json();
    weeks = await Promise.all(plan.weeks.map(id =>
      fetch(`data/weeks/${id}.json`).then(r => { if (!r.ok) throw new Error(id); return r.json(); })));
  }
  weeks.forEach(w => {
    weekById[w.id] = w;
    w.meals.forEach(m => { mealIndex[m.id] = { meal: m, week: w }; });
  });
}

function weekForDate(d = new Date()) {
  const month = d.getMonth() + 1;
  const wk = Math.min(4, Math.ceil(d.getDate() / 7));
  return weeks.find(w => w.monthNum === month && w.week === wk) || null;
}
const week = () => weekById[state.selectedWeek] || weeks[0];

const isNewWeek = w => w && w.format === 2;
function dayLabel(m, w) { return isNewWeek(w) && m.label === 'Reste-Fest' ? '♻️ Reste-Tag' : `Tag ${m.day} · ${m.label}`; }
function orderedMeals(w) {
  const ids = (state.order[w.id] || []).filter(id => w.meals.some(m => m.id === id));
  w.meals.forEach(m => { if (!ids.includes(m.id)) ids.push(m.id); });
  return ids.map(id => w.meals.find(m => m.id === id));
}

/* ---------- Mengen umrechnen ---------- */
const FRAC = { '½': 0.5, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 0.25, '¾': 0.75 };
function parseNum(str) {
  const m = str.match(/^(\d+)?\s*([½⅓⅔¼¾])?$/);
  if (m && (m[1] || m[2])) return (m[1] ? +m[1] : 0) + (m[2] ? FRAC[m[2]] : 0);
  return parseFloat(str.replace(',', '.'));
}
function fmtNum(n, unit) {
  const u = (unit || '').toLowerCase();
  if (u === 'g' || u === 'ml') {
    if (n >= 1000) return String(Math.round(n / 50) * 50);
    if (n >= 100) return String(Math.round(n / 10) * 10);
    return String(Math.round(n));
  }
  if (u === 'kg' || u === 'l') return (Math.round(n * 10) / 10).toString().replace('.', ',');
  const r = Math.round(n * 2) / 2;
  const whole = Math.floor(r);
  const half = r - whole ? '½' : '';
  return whole ? `${whole}${half}` : (half || '½');
}
const QTY_RE = /^(\d+[.,]\d+|\d+[½⅓⅔¼¾]?|[½⅓⅔¼¾])(?:\s*[–-]\s*(\d+))?(\s*)(g|kg|ml|l|EL|TL)?\b/;
function scaleText(text) {
  const f = factor();
  if (f === 1) return text;
  const m = text.match(QTY_RE);
  if (!m) return text;
  const unit = m[4] || '';
  const a = fmtNum(parseNum(m[1].trim()) * f, unit);
  const b = m[2] ? '–' + fmtNum(+m[2] * f, unit) : '';
  let rest = text.slice(m[0].length);
  if (!unit && parseNum(m[1].trim()) <= 1 && parseNum(m[1].trim()) * f > 1) {
    rest = rest.replace(/^(Bio-Zitrone|Zitrone|Limette|Zwiebel|Knoblauchzehe|Möhre|Birne|Gurke|Salatgurke|Aubergine|Stange|Dose|Fenchelknolle|Packung|Rolle|Prise)\b/, w =>
      ({ Packung: 'Packungen', Rolle: 'Rollen', Prise: 'Prisen' })[w] || w + 'n');
  }
  return a + b + m[3] + unit + rest;
}
function scaleStep(text) {
  const f = factor();
  if (f === 1) return text;
  return text.replace(/(\d+(?:,\d+)?)(\s*)(g|kg|ml|l|EL|TL)\b/g, (all, n, sp, unit) => fmtNum(parseFloat(n.replace(',', '.')) * f, unit) + sp + unit);
}
function scaleItemQty(it) {
  const f = factor();
  if (f === 1 || !it.amount) return it.qty;
  const u = it.unit;
  if (u === 'g' || u === 'ml') {
    let v = Math.ceil(it.amount * f / 50) * 50;
    if (v >= 1000 && u === 'g') return `ca. ${(v / 1000).toString().replace('.', ',')} kg`;
    if (v >= 1000 && u === 'ml') return `ca. ${(v / 1000).toString().replace('.', ',')} l`;
    return `ca. ${v} ${u}`;
  }
  return `${Math.ceil(it.amount * f - 0.01)} ${u}`;
}

/* ---------- Preise ---------- */
function activeShopping(w) {
  return w.shopping.map(it => (S().veggie && it.veggie) ? { ...it, ...it.veggie, id: it.id, origName: it.name, isVeggie: true, amount: it.veggie.fromBase ? 0 : it.amount } : it);
}
const weekCost = w => activeShopping(w).reduce((s, i) => s + (i.price || 0), 0) * factor();
const weekCostBio = w => activeShopping(w).reduce((s, i) => s + (i.price || 0) * ((plan.bioFactor || {})[i.section] || 1.5), 0) * factor();
function priceSpan(sum) {
  const r = plan.priceRange || { low: 0.9, high: 1.15 };
  let lo = Math.floor(sum * r.low);
  let hi = Math.ceil(sum * r.high);
  if (hi - lo < 2) hi = lo + 2;
  return `${lo}–${hi} €`;
}

/* ---------- Vegetarisch & Allergene ---------- */
function vegSubs(m, w) {
  if (!S().veggie) return [];
  const ids = new Set(m.ingredients.filter(i => i.use).map(i => i.use));
  return w.shopping.filter(it => it.veggie && ids.has(it.id)).map(it => ({ from: it, to: it.veggie }));
}
function mealAllergens(m, w) {
  const set = new Set(m.allergens || []);
  vegSubs(m, w).forEach(s => {
    if (/lachs|fisch|seelachs|matjes/.test(s.from.id)) set.delete('fisch');
    (s.to.allergens || []).forEach(a => set.add(a));
  });
  return [...set];
}
const myAllergens = (m, w) => mealAllergens(m, w).filter(a => S().allergies.includes(a));

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  if (action) $('button', el).onclick = () => { el.classList.remove('show'); action.run(); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 8000 : 3000);
}

/* ---------- Design ---------- */
function applyTheme() {
  const t = S().theme;
  if (t === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#16211c' : '#faf4e3');
}

/* ---------- Wochenauswahl ---------- */
function renderWeekNav() {
  const w = week();
  const isNow = nowWeek && nowWeek.id === w.id;
  $('#weekCurrent').innerHTML = `<span class="wc-main">${MONTH_LONG[w.monthNum]} · Woche ${w.week} ${icon('chev', 'icon wc-chev')}</span>
    <span class="wc-sub">${isNow ? '● diese Woche' : 'alle Wochen ansehen'}</span>`;
  $('#weekCurrent').setAttribute('aria-label', `${MONTH_LONG[w.monthNum]}, Woche ${w.week}${isNow ? ', diese Woche' : ''}. Woche wählen`);
}
function renderWeekSheet() {
  const months = [];
  weeks.forEach(w => {
    let m = months.find(x => x.num === w.monthNum);
    if (!m) { m = { num: w.monthNum, weeks: [] }; months.push(m); }
    m.weeks.push(w);
  });
  $('#sheetGrid').innerHTML = months.map(m => `
    <div class="month-row">
      <div class="month-name">${MONTH_LONG[m.num]}</div>
      <div class="month-weeks">${m.weeks.map(w => {
        const done = w.meals.filter(x => state.cooked[x.id]).length;
        const active = w.id === state.selectedWeek;
        const isNow = nowWeek && w.id === nowWeek.id;
        const wip = !isNewWeek(w);
        return `<button class="wk ${active ? 'active' : ''} ${isNow ? 'now' : ''} ${wip ? 'wip' : ''}" data-week="${w.id}" aria-pressed="${active}"
          aria-label="${MONTH_LONG[m.num]} Woche ${w.week}: ${esc(w.title)}${wip ? ' (im Umbau)' : ''}${isNow ? ' (diese Woche)' : ''}${done ? `, ${done} von ${w.meals.length} gekocht` : ''}">
          <span class="wk-num">${w.week}</span><span class="wk-dots" aria-hidden="true">${done === w.meals.length ? '✓' : wip && !done ? '🚧' : '•'.repeat(done)}</span>
        </button>`;
      }).join('')}</div>
    </div>`).join('');
  $('#sheetToday').hidden = !nowWeek;
}
let sheetReturnFocus = null;
function openWeekSheet() {
  renderWeekSheet();
  sheetReturnFocus = document.activeElement;
  $('#weekSheet').hidden = false;
  $('#weekCurrent').setAttribute('aria-expanded', 'true');
  document.body.style.overflow = 'hidden';
  const act = $('#sheetGrid .wk.active');
  if (act) { act.scrollIntoView({ block: 'center' }); act.focus(); }
}
function closeWeekSheet() {
  $('#weekSheet').hidden = true;
  $('#weekCurrent').setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
  if (sheetReturnFocus) sheetReturnFocus.focus();
}
function stepWeek(dir) {
  const i = (weeks.indexOf(week()) + dir + weeks.length) % weeks.length; // Jahreskreis: Dezember → Januar
  vibe(8);
  selectWeek(weeks[i].id);
}
function selectWeek(id, { openFirst = true } = {}) {
  state.selectedWeek = id;
  state.selectedFor = nowWeek ? nowWeek.id : null;
  save();
  openMeals.clear();
  if (openFirst) {
    const first = orderedMeals(week()).find(m => !state.cooked[m.id]);
    if (first) openMeals.add(first.id);
  }
  renderWeekNav();
  renderRecipes();
  if (currentView === 'einkauf') renderShopping();
}

/* ---------- Erinnerungen (Einfrieren / Auftauen) ---------- */
function weekReminders(w) {
  const out = [];
  const done = state.reminders[w.id] || {};
  const cookedCount = w.meals.filter(m => state.cooked[m.id]).length;
  activeShopping(w).forEach(it => {
    if (it.isVeggie || !it.store) return;
    const consumers = w.meals.filter(m => m.ingredients.some(i => i.use === it.id));
    const consumerCooked = consumers.length && consumers.every(m => state.cooked[m.id]);
    if (consumerCooked) return;
    const thaw = it.store.match(/Tag (\d+) abends/i);
    const bought = (state.checked[w.id] || {})['s:' + it.id];
    if (/einfrieren/i.test(it.store) && bought && cookedCount === 0 && !done[it.id + ':freeze']) {
      out.push({ key: it.id + ':freeze', icon: '❄️', text: `Nach dem Einkauf: ${it.name} einfrieren.` });
    }
    if (thaw) {
      const n = +thaw[1];
      if (cookedCount >= n - 1 && !done[it.id + ':thaw']) {
        out.push({ key: it.id + ':thaw', icon: '🧊', text: `Heute Abend (Tag ${n}): ${it.name} aus dem Gefrierfach in den Kühlschrank legen – für Tag ${n + 1}.` });
      }
    }
  });
  return out;
}
function remindersHTML(w) {
  const list = weekReminders(w);
  if (!list.length) return '';
  return `<div class="reminders" role="region" aria-label="Erinnerungen">${list.map(r => `
    <div class="reminder"><span class="rem-icon" aria-hidden="true">${r.icon}</span><span class="rem-text">${esc(r.text)}</span>
      <button class="rem-done" data-reminder="${r.key}">Erledigt</button></div>`).join('')}</div>`;
}

/* ---------- Rezepte ---------- */
function renderWeekHead() {
  const w = week();
  const cookedCount = w.meals.filter(m => state.cooked[m.id]).length;
  const affected = S().allergies.length ? w.meals.filter(m => myAllergens(m, w).length).length : 0;
  $('#weekHead').innerHTML = `
    <div class="eyebrow">${esc(w.month)} · Woche ${w.week}${nowWeek && nowWeek.id === w.id ? ' · diese Woche' : ''}</div>
    <h1 class="h1" id="weekTitle">${esc(w.title)}</h1>
    <p class="lead">${esc(w.intro)}</p>
    ${isNewWeek(w) ? '' : `<div class="note note-wip"><strong>🚧 Diese Woche wird gerade umgebaut</strong>Bald gibt es hier drei neue, schnelle Alltagsrezepte und einen Reste-Tag. Bis dahin könnt ihr die bisherigen Rezepte weiter nutzen.</div>`}
    <div class="week-stats">
      <span class="stat persons" role="group" aria-label="Personen">
        <button data-persons="-1" aria-label="Eine Person weniger">−</button>
        <span>👥 ${S().persons} ${S().persons === 1 ? 'Erwachsener' : 'Erwachsene'}${babyOn() ? ' + 👶' : ''}</span>
        <button data-persons="1" aria-label="Eine Person mehr">+</button>
      </span>
      <span class="stat">🛒 ca. ${priceSpan(weekCost(w))}</span>
      <span class="stat">🌱 mit Bio ca. ${priceSpan(weekCostBio(w))}</span>
      <span class="stat">✓ ${cookedCount} von ${w.meals.length} gekocht</span>
      ${S().veggie ? '<span class="stat stat-veggie">🌱 vegetarisch</span>' : ''}
      ${affected ? `<span class="stat stat-warn">⚠️ ${affected} von ${w.meals.length} mit euren Allergenen</span>` : ''}
    </div>
    ${remindersHTML(w)}`;
}

function minutesIn(text) {
  const out = [];
  const re = /(\d+)(?:\s*[–-]\s*(\d+))?\s*Min\./g;
  let m;
  while ((m = re.exec(text))) { const v = +(m[2] || m[1]); if (v >= 2 && !out.includes(v)) out.push(v); }
  return out;
}

/* ---------- Notizen ---------- */
function noteOf(id) { return state.notes[id] || { text: '', flags: [], at: null }; }
function hasNote(id) { const n = state.notes[id]; return !!(n && ((n.text || '').trim() || (n.flags || []).length)); }
function noteDate(iso) { try { return new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
function setNote(id, patch) {
  const n = Object.assign(noteOf(id), patch, { at: new Date().toISOString() });
  if (!(n.text || '').trim() && !(n.flags || []).length) delete state.notes[id]; else state.notes[id] = n;
}
function notesHTML(m) {
  const n = noteOf(m.id);
  return `
    <div class="notes-box">
      <div class="notes-title">📝 Eure Notizen <span class="small">– was würdet ihr beim nächsten Mal anders machen?</span></div>
      <div class="tags note-flags">${NOTE_FLAGS.map(f => `<button class="tag" data-action="noteflag" data-flag="${esc(f)}" aria-pressed="${(n.flags || []).includes(f)}">${esc(f)}</button>`).join('')}</div>
      <label class="sr-only" for="note-${m.id}">Notiz zu ${esc(m.title)}</label>
      <textarea id="note-${m.id}" class="note-input" data-note="${m.id}" rows="3" placeholder="z. B. Möhren fürs Baby 5 Min. länger garen, Sauce war etwas wenig …">${esc(n.text || '')}</textarea>
      <div class="small note-saved" data-note-saved="${m.id}">${n.at ? 'Gespeichert am ' + noteDate(n.at) : 'Wird automatisch gespeichert – nur auf diesem Gerät.'}</div>
    </div>`;
}

function mealCardHTML(m) {
  const w = mealIndex[m.id].week;
  const cooked = !!state.cooked[m.id];
  const open = openMeals.has(m.id);
  const r = state.ratings[m.id];
  const veg = S().veggie && m.type !== 'veggie' && vegSubs(m, w).length;
  const [emo, typeLabel] = veg ? ['🌱', 'Veggie-Variante'] : TYPE[m.type];
  const warn = myAllergens(m, w);
  const badges = [
    `<span class="badge badge-${veg ? 'veggie' : m.type}">${emo} ${typeLabel}</span>`,
    `<span class="badge badge-time">${icon('timer')} ${m.time} Min.</span>`,
    m.label === 'Reste-Fest' && !isNewWeek(w) ? '<span class="badge badge-highlight">♻️ Reste-Fest</span>' : '',
    warn.length ? `<span class="badge badge-warn">⚠️ ${warn.map(a => ALLERGENS[a][0]).join(', ')}</span>` : '',
    r && r.stars ? `<span class="badge badge-rated">${'★'.repeat(r.stars)}</span>` : '',
    hasNote(m.id) ? '<span class="badge badge-note">📝 Notiz</span>' : ''
  ].join('');
  return `
  <article class="card ${cooked ? 'is-cooked' : ''}" data-meal="${m.id}">
    <div class="meal-head">
      <button class="meal-toggle" data-action="toggle" aria-expanded="${open}" aria-controls="body-${m.id}">
        <span class="meal-toggle-text">
          <span class="day-label">${esc(dayLabel(m, w))}</span>
          <span class="meal-title" style="display:block">${esc(m.title)}</span>
          <span class="badges">${badges}</span>
        </span>
        ${icon('chev', 'icon chev')}
      </button>
      <span class="drag-handle" title="Gedrückt halten und ziehen, um die Reihenfolge zu ändern">${icon('grip')}<span class="sr-only">Verschieben</span></span>
    </div>
    <div class="meal-body" id="body-${m.id}" ${open ? '' : 'hidden'}>${open ? mealBodyHTML(m) : ''}</div>
  </article>`;
}

function mealBodyHTML(m) {
  const w = mealIndex[m.id].week;
  const baby = babyOn();
  const st = stage();
  const done = new Set(state.steps[m.id] || []);
  const cooked = !!state.cooked[m.id];
  const r = state.ratings[m.id] || {};
  const subs = vegSubs(m, w);
  const subBy = Object.fromEntries(subs.map(s => [s.from.id, s.to]));
  const warn = myAllergens(m, w);
  const branchHint = baby ? `<div class="branch">🍼 <b>${esc(st.branch)}</b></div>` : '';

  const ings = m.ingredients.map(i => {
    const sub = i.use && subBy[i.use];
    const notBaby = baby && (i.notForBaby || (sub && sub.notForBaby));
    const text = sub ? `${sub.name}${sub.qty ? ' (' + scaleText(sub.qty) + ')' : ''} statt ${scaleText(i.text)}` : scaleText(i.text);
    return `<li class="ing ${notBaby ? 'not-baby' : ''} ${sub ? 'ing-veggie' : ''}" ${notBaby ? `data-avoid="${esc(st.avoid)}"` : ''}>${esc(text)}</li>`;
  }).join('');

  const steps = m.steps.map((s, i) => {
    const mins = minutesIn(s);
    const timers = mins.length ? `<div class="timer-btns">${mins.map(v =>
      `<button class="timer-btn" data-action="timer" data-min="${v}" data-step="${i + 1}">${icon('timer')} ${v} Min.</button>`).join('')}</div>` : '';
    return `<li class="step ${done.has(i) ? 'done' : ''}" data-step="${i}">
        <div style="flex:1">
          <button class="step-btn" data-action="step" data-step="${i}" aria-pressed="${done.has(i)}">
            <span class="step-num">${i + 1}</span><span class="step-text">${esc(scaleStep(s))}</span>
          </button>
          ${timers}
        </div>
      </li>` + (baby && m.babyAfterStep === i + 1 ? `<li>${branchHint}</li>` : '');
  }).join('');

  const rating = (cooked || r.stars || (r.tags && r.tags.length)) ? `
    <div class="rating">
      <div class="rating-title">Wie war’s?</div>
      <div class="stars" role="group" aria-label="Bewertung">
        ${[1, 2, 3, 4, 5].map(n => `<button class="star" data-action="star" data-stars="${n}" aria-pressed="${(r.stars || 0) >= n}" aria-label="${n} von 5 Sternen">${(r.stars || 0) >= n ? '★' : '☆'}</button>`).join('')}
      </div>
      <div class="tags">${TAGS.map(t => `<button class="tag" data-action="tag" data-tag="${esc(t)}" aria-pressed="${(r.tags || []).includes(t)}">${esc(t)}</button>`).join('')}</div>
    </div>` : '';

  return `
    ${subs.length ? `<div class="note note-veggie"><strong>🌱 Vegetarische Variante</strong>${subs.map(s => esc(s.to.hint)).join('<br>')}</div>` : ''}
    ${warn.length ? `<div class="note note-warn"><strong>⚠️ Enthält ${esc(warn.map(a => ALLERGENS[a][0]).join(', '))}</strong>${warn.map(a => esc(ALLERGENS[a][1])).join('<br>')}<br><span class="small">Automatisch aus den Zutaten erkannt – Fertigprodukte bitte selbst prüfen.</span></div>` : ''}
    <h3 class="section-title">Zutaten${factor() !== 1 ? ` <span class="small" style="text-transform:none;letter-spacing:0;font-weight:400">– für ${S().persons} ${S().persons === 1 ? 'Erwachsenen' : 'Erwachsene'} umgerechnet</span>` : ''}</h3>
    <ul class="ing-list" role="list" style="list-style:none">${ings}</ul>
    <h3 class="section-title">Zubereitung <span class="small" style="text-transform:none;letter-spacing:0;font-weight:400">– Schritt antippen zum Abhaken</span></h3>
    ${baby && m.babyAfterStep === 0 ? `<div class="branch">🍼 <b>Portion fürs Kind separat zubereiten</b> – siehe Tipp unten.</div>` : ''}
    <ol class="steps">${steps}</ol>
    <div class="note note-kniff"><strong>💡 Küchen-Kniff</strong>${esc(m.kniff)}</div>
    ${baby ? `<div class="note note-baby"><strong>👶 ${esc(st.label)} am Familientisch</strong>${esc(m.baby)}${st.note ? `<br><br>${esc(st.note)}` : ''}</div>` : ''}
    ${notesHTML(m)}
    <div class="cook-tools">
      <button class="tool-btn" data-action="wake" aria-pressed="${!!wakeLock}">${icon('sun')} Bildschirm anlassen</button>
      ${done.size ? `<button class="tool-btn" data-action="reset-steps">${icon('undo')} Schritte zurücksetzen</button>` : ''}
    </div>
    ${cooked
      ? `${rating}<div class="done-actions">
          <button class="btn-primary" data-action="collapse">${icon('chev', 'icon flip')} Zuklappen</button>
          <button class="btn-secondary" data-action="again">🔁 Nochmal kochen</button>
        </div>`
      : `${rating}<button class="btn-primary" data-action="cooked">${icon('check')} Gericht gekocht!</button>`}
  `;
}

function renderRecipes() {
  const w = week();
  renderWeekHead();
  const el = $('#meals');
  el.innerHTML = orderedMeals(w).map(mealCardHTML).join('');
  initSortable(el, w);
}
function rerenderMeal(id) {
  const card = $(`.card[data-meal="${id}"]`);
  if (!card) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = mealCardHTML(mealIndex[id].meal).trim();
  card.replaceWith(tmp.firstElementChild);
}

let sortable = null;
function initSortable(el, w) {
  if (sortable) { sortable.destroy(); sortable = null; }
  if (typeof Sortable === 'undefined') return;
  sortable = new Sortable(el, {
    handle: '.drag-handle', animation: 150, delay: 120, delayOnTouchOnly: true,
    onChoose: () => vibe(25),
    onEnd: () => { state.order[w.id] = $$('.card', el).map(c => c.dataset.meal); save(); vibe(15); }
  });
}

function onWeekHeadClick(e) {
  const p = e.target.closest('[data-persons]');
  if (p) { changePersons(+p.dataset.persons); return; }
  const r = e.target.closest('[data-reminder]');
  if (r) {
    const w = week();
    (state.reminders[w.id] || (state.reminders[w.id] = {}))[r.dataset.reminder] = true;
    save();
    vibe(10);
    renderWeekHead();
  }
}
function changePersons(d) {
  const n = Math.min(8, Math.max(1, S().persons + d));
  if (n === S().persons) return;
  S().persons = n;
  save();
  vibe(8);
  renderRecipes();
  if (currentView === 'einkauf') renderShopping();
}

function onMealsClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const card = btn.closest('.card');
  const id = card && card.dataset.meal;
  const m = id && mealIndex[id].meal;
  switch (btn.dataset.action) {
    case 'toggle':
      vibe(8);
      if (openMeals.has(id)) openMeals.delete(id); else openMeals.add(id);
      rerenderMeal(id);
      break;
    case 'step': {
      const i = +btn.dataset.step;
      const set = new Set(state.steps[id] || []);
      if (set.has(i)) set.delete(i); else set.add(i);
      state.steps[id] = [...set];
      save();
      vibe(10);
      btn.closest('.step').classList.toggle('done', set.has(i));
      btn.setAttribute('aria-pressed', set.has(i));
      if (set.size <= 1) rerenderMeal(id);
      break;
    }
    case 'reset-steps':
      delete state.steps[id]; save(); rerenderMeal(id);
      break;
    case 'timer':
      startTimer(+btn.dataset.min, `${m.title.split(/[,:&]| mit /)[0].trim()} · Schritt ${btn.dataset.step}`);
      break;
    case 'wake':
      toggleWakeLock();
      break;
    case 'cooked': {
      state.cooked[id] = true;
      save();
      vibe([20, 40, 20]);
      openMeals.add(id);
      rerenderMeal(id);
      renderWeekHead();
      rain();
      const rate = $(`.card[data-meal="${id}"] .rating`);
      if (rate) rate.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
      toast('Guten Appetit! Magst du bewerten?', { label: 'Rückgängig', run: () => { delete state.cooked[id]; save(); rerenderMeal(id); renderWeekHead(); } });
      break;
    }
    case 'collapse': {
      openMeals.delete(id);
      rerenderMeal(id);
      const next = orderedMeals(week()).find(x => !state.cooked[x.id]);
      if (next && !openMeals.has(next.id)) { openMeals.add(next.id); rerenderMeal(next.id); }
      const target = $(`.card[data-meal="${next ? next.id : id}"]`);
      if (target) target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      break;
    }
    case 'again':
      delete state.cooked[id];
      delete state.steps[id];
      save();
      vibe(15);
      rerenderMeal(id);
      renderWeekHead();
      toast('Zurückgesetzt – viel Spaß beim Nochmal-Kochen! Die Bewertung bleibt.');
      break;
    case 'star': {
      const r = state.ratings[id] || { stars: 0, tags: [] };
      const n = +btn.dataset.stars;
      r.stars = r.stars === n ? 0 : n;
      state.ratings[id] = r;
      save();
      vibe(10);
      rerenderMeal(id);
      break;
    }
    case 'noteflag': {
      const f = btn.dataset.flag, flags = noteOf(id).flags || [];
      setNote(id, { flags: flags.includes(f) ? flags.filter(x => x !== f) : [...flags, f] });
      save();
      vibe(10);
      rerenderMeal(id);
      break;
    }
    case 'tag': {
      const r = state.ratings[id] || { stars: 0, tags: [] };
      const t = btn.dataset.tag;
      r.tags = (r.tags || []).includes(t) ? r.tags.filter(x => x !== t) : [...(r.tags || []), t];
      state.ratings[id] = r;
      save();
      rerenderMeal(id);
      break;
    }
  }
}

function rain() {
  if (reduceMotion()) return;
  const emojis = ['🥕', '🥦', '🍅', '🍄', '🧅', '🍠', '🥬', '🫘', '🍐', '🎉'];
  for (let i = 0; i < 36; i++) {
    const el = document.createElement('div');
    el.className = 'rain';
    el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    el.style.left = Math.random() * 100 + 'vw';
    el.style.animationDuration = (Math.random() * 1.8 + 1.6) + 's';
    el.style.setProperty('--drift', (Math.random() * 100 - 50) + 'px');
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }
}

/* ---------- Timer ---------- */
const timers = [];
let timerTick = null;
let audioCtx = null;
function ensureAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) { audioCtx = null; }
}
function beep() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.35, 0.7].forEach(off => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t0 + off);
    g.gain.exponentialRampToValueAtTime(0.4, t0 + off + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.25);
    o.connect(g).connect(audioCtx.destination);
    o.start(t0 + off);
    o.stop(t0 + off + 0.3);
  });
}
function startTimer(min, label) {
  ensureAudio();
  timers.push({ id: String(Date.now() + Math.random()), end: Date.now() + min * 60000, label, ringing: false });
  renderTimers();
  if (!timerTick) timerTick = setInterval(tickTimers, 1000);
  toast(`Timer für ${min} Min. läuft`);
}
function tickTimers() {
  const now = Date.now();
  timers.forEach(t => {
    if (!t.ringing && now >= t.end) { t.ringing = true; vibe([300, 150, 300, 150, 300]); beep(); toast(`⏰ ${t.label} – fertig!`); }
  });
  if (!timers.length) { clearInterval(timerTick); timerTick = null; }
  renderTimers();
}
function renderTimers() {
  const bar = $('#timerBar');
  bar.hidden = !timers.length;
  bar.innerHTML = timers.map(t => {
    const left = Math.max(0, Math.round((t.end - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, '0');
    const ss = String(left % 60).padStart(2, '0');
    return `<span class="timer-pill ${t.ringing ? 'ringing' : ''}">${icon('timer')} ${esc(t.label)} · ${t.ringing ? 'Fertig!' : `${mm}:${ss}`}
      <button data-timer="${t.id}" aria-label="Timer beenden">${icon('x')}</button></span>`;
  }).join('');
}

/* ---------- Bildschirm anlassen ---------- */
let wakeLock = null;
let wantWake = false;
async function requestWake() {
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; updateWakeButtons(); });
  } catch (e) { wakeLock = null; }
  updateWakeButtons();
}
async function toggleWakeLock() {
  if (!('wakeLock' in navigator)) { toast('Dein Browser kann den Bildschirm leider nicht wach halten.'); return; }
  if (wakeLock) { wantWake = false; await wakeLock.release(); wakeLock = null; updateWakeButtons(); toast('Bildschirm darf wieder ausgehen'); return; }
  wantWake = true;
  await requestWake();
  if (wakeLock) toast('Bildschirm bleibt an, solange die App offen ist');
}
function updateWakeButtons() { $$('[data-action="wake"]').forEach(b => b.setAttribute('aria-pressed', !!wakeLock)); }
document.addEventListener('visibilitychange', () => { if (wantWake && document.visibilityState === 'visible' && !wakeLock) requestWake(); });

/* ---------- Einkaufen ---------- */
function shoppingItems(w) {
  const pantry = state.pantry[w.id] || {};
  const items = activeShopping(w).filter(i => !i.fromBase).map(i => ({ key: 's:' + i.id, ...i, qty: i.isVeggie ? (factor() === 1 ? i.qty : scaleText(i.qty)) : scaleItemQty(i) }));
  w.pantry.forEach(p => { if (pantry[p.id] === 'buy') items.push({ key: 'p:' + p.id, ...p, fromPantry: true }); });
  plan.basePantry.forEach(b => { if (state.base[b.id]) items.push({ key: 'b:' + b.id, name: b.name, qty: '', section: 'Grundvorrat', price: 0 }); });
  return items;
}
function renderShopping() {
  const w = week();
  const checked = state.checked[w.id] || {};
  const pantry = state.pantry[w.id] || {};
  const items = shoppingItems(w);
  const doneCount = items.filter(i => checked[i.key]).length;
  const sections = [...plan.sections, 'Grundvorrat'];
  const groups = sections.map(sec => {
    const list = items.filter(i => i.section === sec);
    if (!list.length) return '';
    return `<h3 class="group-title">${esc(sec)}</h3>` + list.map(i => `
      <div class="swipe" data-swipe="check" data-key="${i.key}">
        <div class="swipe-bg right">✓ Abhaken</div>
        <div class="swipe-item">
          <button class="check-row" role="checkbox" aria-checked="${!!checked[i.key]}" data-action="check" data-key="${i.key}">
            <span class="check-box"></span>
            <span class="item-main">
              <span class="item-name">${esc(i.name)}</span> ${i.qty ? `<span class="item-qty">· ${esc(i.qty)}</span>` : ''}
              ${i.isVeggie ? `<span class="item-note veg">🌱 statt ${esc(i.origName)}</span>` : ''}
              ${i.fromPantry ? '<span class="item-note">aus dem Vorrat nachkaufen</span>' : ''}
              ${factor() !== 1 && !i.isVeggie && i.key.startsWith('s:') ? `<span class="item-note">Packung im Plan: ${esc(w.shopping.find(x => x.id === i.id).qty)}</span>` : ''}
              ${i.store && !i.isVeggie ? `<span class="item-note store">❄️ ${esc(i.store)}</span>` : ''}
              ${i.tip && !i.isVeggie ? `<span class="item-note">💡 ${esc(i.tip)}</span>` : ''}
            </span>
          </button>
        </div>
      </div>`).join('');
  }).join('');
  const pantryRows = w.pantry.map(p => `
    <div class="swipe" data-swipe="pantry" data-pantry="${p.id}">
      <div class="swipe-bg right">✓ Hab ich</div>
      <div class="swipe-bg left">🛒 Kaufen</div>
      <div class="swipe-item pantry-row">
        <span class="item-main"><span class="item-name">${esc(p.name)}</span> <span class="item-qty">· ${esc(p.qty)}</span></span>
        <span class="seg" role="group" aria-label="${esc(p.name)}">
          <button class="have" data-action="pantry" data-id="${p.id}" data-status="have" aria-pressed="${pantry[p.id] === 'have'}">Hab ich</button>
          <button class="buy" data-action="pantry" data-id="${p.id}" data-status="buy" aria-pressed="${pantry[p.id] === 'buy'}">Kaufen</button>
        </span>
      </div>
    </div>`).join('');
  const baseRows = plan.basePantry.map(b => `
    <button class="check-row" role="checkbox" aria-checked="${!!state.base[b.id]}" data-action="base" data-id="${b.id}">
      <span class="check-box"></span><span class="item-main">${esc(b.name)}</span>
    </button>`).join('');
  $('#shopping').innerHTML = `
    <div class="week-head">
      <div class="eyebrow">${esc(w.month)} · Woche ${w.week}</div>
      <h1 class="h1">${esc(w.title)}</h1>
      ${remindersHTML(w)}
    </div>
    <div class="card panel">
      <div class="panel-head">
        <h2 class="h2">Einkaufsliste</h2>
        <span class="row-btns" style="margin:0">
          <button class="share-btn" data-action="share">${icon('share')} Teilen</button>
        </span>
      </div>
      <div class="progress" aria-hidden="true"><span style="width:${items.length ? (doneCount / items.length) * 100 : 0}%"></span></div>
      <p class="small">${doneCount} von ${items.length} erledigt · für ${S().persons} ${S().persons === 1 ? 'Erwachsenen' : 'Erwachsene'} · ca. ${priceSpan(weekCost(w))}, mit Bio ca. ${priceSpan(weekCostBio(w))}</p>
      <p class="small" style="margin-top:4px">Antippen oder nach rechts wischen zum Abhaken.</p>
      ${groups}
    </div>
    <div class="card panel">
      <h2 class="h2">Vorrat dieser Woche</h2>
      <p class="small" style="margin:4px 0 6px">Haltbares, das ihr vielleicht schon habt. „Kaufen“ setzt es auf die Liste. Wischen geht auch: rechts = hab ich, links = kaufen.</p>
      ${pantryRows}
    </div>
    <div class="card panel">
      <details class="base" ${baseOpen ? 'open' : ''}>
        <summary>Grundvorrat (für alle Wochen) ${icon('chev', 'icon chev')}</summary>
        <p class="small" style="margin-top:6px">Diese Basics setzen die Rezepte voraus. Was fehlt, antippen – es landet auf der Einkaufsliste.</p>
        <div class="base-grid">${baseRows}</div>
      </details>
    </div>
    <p class="small" style="padding:0 4px 12px">${esc(plan.priceNote)}</p>`;
}
function toggleCheck(key) {
  const w = week();
  const c = state.checked[w.id] || (state.checked[w.id] = {});
  if (c[key]) delete c[key]; else c[key] = true;
  save();
  vibe(12);
  renderShopping();
  const it = key.startsWith('s:') && activeShopping(w).find(i => 's:' + i.id === key);
  if (c[key] && it && !it.isVeggie && it.store && /einfrieren/i.test(it.store)) toast(`❄️ Denk dran: ${it.name} nach dem Einkauf einfrieren.`);
}
function setPantry(id, status) {
  const w = week();
  const p = state.pantry[w.id] || (state.pantry[w.id] = {});
  if (p[id] === status) delete p[id]; else p[id] = status;
  if (p[id] !== 'buy' && state.checked[w.id]) delete state.checked[w.id]['p:' + id];
  save();
  vibe(12);
  renderShopping();
}
async function shareList() {
  const w = week();
  const checked = state.checked[w.id] || {};
  const items = shoppingItems(w).filter(i => !checked[i.key]);
  let text = `🛒 Restlos Lecker – ${w.month}, Woche ${w.week} (${w.title})\n`;
  [...plan.sections, 'Grundvorrat'].forEach(sec => {
    const list = items.filter(i => i.section === sec);
    if (list.length) text += `\n${sec}:\n` + list.map(i => `- ${i.name}${i.qty ? ' – ' + i.qty : ''}`).join('\n') + '\n';
  });
  text += `\nWocheneinkauf ca. ${priceSpan(weekCost(w))} (grobe Schätzung)`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Einkaufsliste', text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Einkaufsliste kopiert'); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Einkaufsliste kopiert'); } catch (err) { toast('Kopieren hat leider nicht geklappt'); }
    ta.remove();
  }
}
function onShoppingClick(e) {
  const r = e.target.closest('[data-reminder]');
  if (r) { onWeekHeadClick(e); renderShopping(); return; }
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'check') toggleCheck(btn.dataset.key);
  else if (a === 'pantry') setPantry(btn.dataset.id, btn.dataset.status);
  else if (a === 'base') { baseOpen = true; if (state.base[btn.dataset.id]) delete state.base[btn.dataset.id]; else state.base[btn.dataset.id] = true; save(); renderShopping(); }
  else if (a === 'share') shareList();
}

/* ---------- Wischen ---------- */
let sw = null;
document.addEventListener('touchstart', e => {
  const item = e.target.closest('.swipe-item');
  if (!item || e.target.closest('.seg')) return;
  sw = { item, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, active: false, row: item.parentElement };
  item.style.transition = 'none';
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!sw) return;
  const dx = e.touches[0].clientX - sw.x;
  const dy = e.touches[0].clientY - sw.y;
  if (!sw.active) {
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) sw.active = true;
    else if (Math.abs(dy) > 10) { sw = null; return; }
  }
  if (sw.active) {
    if (e.cancelable) e.preventDefault();
    const both = sw.row.dataset.swipe === 'pantry';
    sw.dx = Math.max(both ? -110 : 0, Math.min(110, dx));
    sw.item.style.transform = `translateX(${sw.dx}px)`;
  }
}, { passive: false });
document.addEventListener('touchend', () => {
  if (!sw) return;
  const { item, row, dx, active } = sw;
  sw = null;
  item.style.transition = 'transform 0.25s';
  item.style.transform = '';
  if (!active) return;
  if (row.dataset.swipe === 'check' && dx > 60) toggleCheck(row.dataset.key);
  if (row.dataset.swipe === 'pantry' && dx > 60) setPantry(row.dataset.pantry, 'have');
  if (row.dataset.swipe === 'pantry' && dx < -60) setPantry(row.dataset.pantry, 'buy');
});

/* ---------- Kniff-Lexikon ---------- */
let lexFilter = 'alle';
let lexQuery = '';
function allKniffs() {
  const list = [...(plan.ruhlman || []).map(b => ({ id: 'r:' + b.id, title: b.title, text: b.text, kind: 'ruhlman' })),
    ...(plan.basics || []).map(b => ({ id: 'b:' + b.id, title: b.title, text: b.text, kind: 'basis' }))];
  weeks.forEach(w => w.meals.forEach(m => {
    const i = m.kniff.indexOf(':');
    const title = i > 3 && i < 60 ? m.kniff.slice(0, i) : m.title;
    const text = i > 3 && i < 60 ? m.kniff.slice(i + 1).trim() : m.kniff;
    list.push({ id: 'm:' + m.id, title, text, kind: 'rezept', meal: m, week: w });
  }));
  return list;
}
function renderLexikon() {
  const all = allKniffs();
  const learned = state.learned;
  const q = lexQuery.trim().toLowerCase();
  const list = all.filter(k =>
    (lexFilter === 'alle' || (lexFilter === 'basis' && k.kind === 'basis') || (lexFilter === 'ruhlman' && k.kind === 'ruhlman') || (lexFilter === 'rezept' && k.kind === 'rezept') || (lexFilter === 'offen' && !learned[k.id])) &&
    (!q || (k.title + ' ' + k.text).toLowerCase().includes(q)));
  const count = all.filter(k => learned[k.id]).length;
  const chip = (id, label) => `<button class="tag" data-lexfilter="${id}" aria-pressed="${lexFilter === id}">${label}</button>`;
  $('#lexList').innerHTML = `
    <div class="lex-progress"><div class="progress"><span style="width:${(count / all.length) * 100}%"></span></div>
      <p class="small">${count} von ${all.length} Kniffen gelernt</p></div>
    <div class="tags" style="justify-content:flex-start;margin:6px 0 12px">${chip('alle', 'Alle')}${chip('ruhlman', '🧑‍🍳 Ruhlman')}${chip('basis', 'Grundlagen')}${chip('rezept', 'Aus Rezepten')}${chip('offen', 'Noch offen')}</div>
    ${lexFilter === 'ruhlman' ? `<div class="note note-kniff"><strong>🧑‍🍳 Kochen wie Michael Ruhlman</strong>Der US-Kochbuchautor (u. a. „Ratio“ und „Ruhlman’s Twenty“) setzt auf wenige Grundtechniken statt auf auswendig gelernte Rezepte. Wer sie versteht, kann fast alles kochen – auch ohne Rezept. Die Rezepte der App zeigen sie nach und nach.</div>` : ''}
    ${list.length ? list.slice(0, 200).map(k => `
      <div class="card lex ${learned[k.id] ? 'is-learned' : ''}">
        <div class="lex-kind">${k.kind === 'basis' ? '📘 Grundlage' : k.kind === 'ruhlman' ? '🧑‍🍳 Ruhlmans Grundtechnik' : `🍲 ${esc(k.week.month)} · Woche ${k.week.week}`}</div>
        <h3 class="lex-title">${esc(k.title)}</h3>
        <p>${esc(k.text)}</p>
        <div class="row-btns">
          <button class="tool-btn" data-learn="${k.id}" aria-pressed="${!!learned[k.id]}">${learned[k.id] ? '✓ Gelernt' : 'Als gelernt markieren'}</button>
          ${k.meal ? `<button class="tool-btn" data-gomeal="${k.meal.id}">Zum Rezept</button>` : ''}
        </div>
      </div>`).join('') : '<div class="card empty"><p>Nichts gefunden.</p></div>'}
    ${list.length > 200 ? `<p class="small" style="text-align:center">Weitere ${list.length - 200} Kniffe – Suche oder Filter nutzen.</p>` : ''}`;
}
function onLexClick(e) {
  const f = e.target.closest('[data-lexfilter]');
  if (f) { lexFilter = f.dataset.lexfilter; renderLexikon(); return; }
  const l = e.target.closest('[data-learn]');
  if (l) {
    const id = l.dataset.learn;
    if (state.learned[id]) delete state.learned[id]; else state.learned[id] = true;
    save(); vibe(10);
    const scroll = window.scrollY;
    renderLexikon();
    window.scrollTo(0, scroll);
    return;
  }
  const g = e.target.closest('[data-gomeal]');
  if (g) openMeal(g.dataset.gomeal);
}

let noteTimer = null;
function onNoteInput(e) {
  const ta = e.target.closest('[data-note]');
  if (!ta) return;
  const id = ta.dataset.note;
  setNote(id, { text: ta.value });
  clearTimeout(noteTimer);
  noteTimer = setTimeout(save, 400);
  const card = ta.closest('.card');
  const badges = card && card.querySelector('.badges');
  const badge = badges && badges.querySelector('.badge-note');
  if (badges && hasNote(id) && !badge) badges.insertAdjacentHTML('beforeend', '<span class="badge badge-note">📝 Notiz</span>');
  if (badge && !hasNote(id)) badge.remove();
  const info = card && card.querySelector(`[data-note-saved="${id}"]`);
  if (info) info.textContent = hasNote(id) ? 'Gespeichert am ' + noteDate(new Date().toISOString()) : 'Wird automatisch gespeichert – nur auf diesem Gerät.';
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && noteTimer) { clearTimeout(noteTimer); save(); } });

/* ---------- Feedback teilen ---------- */
async function shareText(title, text, okMsg) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg); } catch (err) { toast('Kopieren hat leider nicht geklappt'); }
    ta.remove();
  }
}
function feedbackEntries() {
  const ids = new Set([...Object.keys(state.notes), ...Object.keys(state.ratings).filter(id => { const r = state.ratings[id]; return r && (r.stars || (r.tags || []).length); })]);
  return [...ids].filter(id => mealIndex[id]).map(id => ({ id, meal: mealIndex[id].meal, week: mealIndex[id].week, note: state.notes[id], rating: state.ratings[id] }))
    .sort((a, b) => plan.weeks.indexOf(a.week.id) - plan.weeks.indexOf(b.week.id) || a.meal.day - b.meal.day);
}
function shareFeedback() {
  const list = feedbackEntries();
  if (!list.length) { toast('Noch keine Notizen oder Bewertungen'); return; }
  const st = STAGES[S().babyStage];
  let text = `📝 Restlos Lecker – Rezept-Feedback (Stand ${noteDate(new Date().toISOString())})\n`;
  text += `Für ${S().persons} ${S().persons === 1 ? 'Erwachsenen' : 'Erwachsene'}${babyOn() ? ' + ' + st.label : ''}${S().veggie ? ' · vegetarisch' : ''}\n`;
  list.forEach(({ id, meal, week: w, note, rating }) => {
    text += `\n[${id}] ${w.month}, Woche ${w.week}, Tag ${meal.day}: ${meal.title}\n`;
    if (rating && rating.stars) text += `Bewertung: ${'★'.repeat(rating.stars)}${'☆'.repeat(5 - rating.stars)}\n`;
    if (rating && (rating.tags || []).length) text += `Gut: ${rating.tags.join(', ')}\n`;
    if (note && (note.flags || []).length) text += `Hinweise: ${note.flags.join(', ')}\n`;
    if (note && (note.text || '').trim()) text += `Notiz: ${note.text.trim()}\n`;
  });
  shareText('Rezept-Feedback', text, 'Feedback kopiert – jetzt z. B. in eine Nachricht einfügen');
}

/* ---------- Favoriten ---------- */
function renderFavorites() {
  const favs = Object.entries(state.ratings).filter(([id, r]) => r.stars >= 4 && mealIndex[id]).sort((a, b) => b[1].stars - a[1].stars);
  const notes = Object.keys(state.notes).filter(id => mealIndex[id] && hasNote(id))
    .sort((a, b) => String(state.notes[b].at).localeCompare(String(state.notes[a].at)));
  const el = $('#favorites');
  const favHTML = favs.length ? favs.map(([id, r]) => {
    const { meal, week: w } = mealIndex[id];
    return `<div class="card"><button class="fav" data-fav="${id}">
      <span style="flex:1;min-width:0">
        <span class="day-label">${esc(w.month)} · Woche ${w.week} · Tag ${meal.day}</span>
        <span class="meal-title" style="display:block">${esc(meal.title)}</span>
        <span class="fav-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span>
        ${(r.tags || []).length ? `<span class="tags" style="justify-content:flex-start">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>` : ''}
      </span>${icon('chev', 'icon rot-90')}
    </button></div>`;
  }).join('') : `<div class="card empty"><div style="font-size:2.2rem">⭐</div><p>Noch keine Favoriten.</p><p class="small">Bewerte gekochte Gerichte mit 4 oder 5 Sternen, dann tauchen sie hier auf.</p></div>`;
  const notesHTMLList = notes.length ? notes.map(id => {
    const { meal, week: w } = mealIndex[id];
    const n = state.notes[id];
    return `<div class="card"><button class="fav" data-fav="${id}">
      <span style="flex:1;min-width:0">
        <span class="day-label">${esc(w.month)} · Woche ${w.week} · Tag ${meal.day}</span>
        <span class="meal-title" style="display:block">${esc(meal.title)}</span>
        ${(n.flags || []).length ? `<span class="tags" style="justify-content:flex-start">${n.flags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>` : ''}
        ${(n.text || '').trim() ? `<span class="note-excerpt">${esc(n.text.trim())}</span>` : ''}
        <span class="small">${noteDate(n.at)}</span>
      </span>${icon('chev', 'icon rot-90')}
    </button></div>`;
  }).join('') : `<div class="card empty"><div style="font-size:2.2rem">📝</div><p>Noch keine Notizen.</p><p class="small">Unten in jedem Rezept könnt ihr festhalten, was ihr beim nächsten Mal anders machen würdet – zum Beispiel „Möhren fürs Baby länger garen“.</p></div>`;
  el.innerHTML = `
    <h2 class="h2 fav-section">⭐ Favoriten</h2>${favHTML}
    <div class="fav-section notes-head"><h2 class="h2">📝 Notizen</h2>${feedbackEntries().length ? `<button class="share-btn" data-action="share-feedback">${icon('share')} Feedback teilen</button>` : ''}</div>
    ${notesHTMLList}`;
}
function openMeal(id) {
  const { week: w } = mealIndex[id];
  selectWeek(w.id, { openFirst: false });
  openMeals.add(id);
  switchView('rezepte');
  rerenderMeal(id);
  const card = $(`.card[data-meal="${id}"]`);
  if (card) card.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
}

/* ---------- Einführung ---------- */
const INTRO = [
  ['🍲', 'Willkommen bei Restlos Lecker', 'Einmal einkaufen, drei schnelle Rezepte und ein Reste-Tag: Für jede Woche im Jahr gibt es einen saisonalen Plan für die ganze Familie – günstig, überraschend und so geplant, dass nichts übrig bleibt.'],
  ['📅', 'Deine Woche', 'Die App öffnet automatisch die aktuelle Woche. Mit den Pfeilen oben blätterst du, ein Tipp auf die Mitte zeigt alle Monate auf einen Blick.'],
  ['🛒', 'Einmal einkaufen', 'Unter „Einkaufen“ steht alles für die Woche, sortiert nach Abteilung. Im Vorrat markierst du, was schon da ist. Mit „Teilen“ geht die Liste z. B. per WhatsApp an den Partner. Erinnerungen sagen dir, wann etwas eingefroren oder aufgetaut werden muss.'],
  ['👩‍🍳', 'Kochen mit Kniff', 'Schritte abhaken, Zeitangaben starten einen Timer, „Bildschirm anlassen“ hält das Handy wach. Unter jedem Rezept steht ein Küchen-Kniff – alle gesammelt im Tab „Kniffe“.'],
  ['👶', 'Baby am Familientisch', 'Ein blauer Hinweis zeigt, wann die Portion fürs Kind abgenommen wird – bevor gewürzt wird. Das Alter stellst du unter „Info“ ein, ein- und ausschalten oben rechts.'],
  ['⚙️', 'Passend für euch', 'Unter „Info“ stellst du ein, für wie viele Personen gekocht wird, ob vegetarisch und welche Allergien zu beachten sind. Mengen, Einkaufsliste und Hinweise passen sich an.'],
  ['⭐', 'Gekocht? Bewerten & notieren!', 'Nach dem Essen auf „Gericht gekocht“ tippen und Sterne vergeben. Unten in jedem Rezept könnt ihr Notizen festhalten, etwa „fürs Baby länger garen“. Favoriten und Notizen sammeln sich im Tab „Favoriten“. Diese Einführung findest du jederzeit wieder unter „Info“.']
];
let introStep = 0;
let introReturnFocus = null;
function renderIntro() {
  const [emo, title, text] = INTRO[introStep];
  const last = introStep === INTRO.length - 1;
  $('#intro').innerHTML = `
    <div class="intro-card" role="dialog" aria-modal="true" aria-labelledby="introTitle" aria-describedby="introText">
      <button class="intro-skip" data-intro="skip">Überspringen</button>
      <div class="intro-emoji" aria-hidden="true">${emo}</div>
      <h2 class="h1" id="introTitle">${title}</h2>
      <p class="lead" id="introText">${text}</p>
      <div class="intro-dots" aria-hidden="true">${INTRO.map((_, i) => `<span class="${i === introStep ? 'on' : ''}"></span>`).join('')}</div>
      <p class="sr-only" aria-live="polite">Schritt ${introStep + 1} von ${INTRO.length}</p>
      <div class="intro-nav">
        ${introStep ? '<button class="btn-secondary" data-intro="back">Zurück</button>' : '<span></span>'}
        <button class="btn-primary" data-intro="${last ? 'done' : 'next'}">${last ? 'Los geht’s' : 'Weiter'}</button>
      </div>
      ${introStep === 0 ? '<p class="small intro-hint">Du kannst die Einführung überspringen und später unter „Info“ nachlesen.</p>' : ''}
    </div>`;
  const primary = $('#intro [data-intro="next"], #intro [data-intro="done"]');
  if (primary) primary.focus();
}
function openIntro() {
  introStep = 0;
  introReturnFocus = document.activeElement;
  $('#intro').hidden = false;
  document.body.style.overflow = 'hidden';
  renderIntro();
}
function closeIntro(skipped) {
  $('#intro').hidden = true;
  document.body.style.overflow = '';
  state.onboarded = true;
  save();
  if (skipped) toast('Die Einführung findest du jederzeit unter „Info“.');
  if (introReturnFocus && introReturnFocus.focus) introReturnFocus.focus();
}
function onIntroClick(e) {
  const b = e.target.closest('[data-intro]');
  if (!b) return;
  const a = b.dataset.intro;
  if (a === 'next') { introStep++; renderIntro(); }
  else if (a === 'back') { introStep--; renderIntro(); }
  else if (a === 'done') closeIntro(false);
  else if (a === 'skip') closeIntro(true);
}

/* ---------- Info, Einstellungen & Datensicherung ---------- */
async function renderInfo() {
  let persisted = null;
  try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) { persisted = null; }
  const s = S();
  const seg = (name, opts, cur) => `<span class="seg seg-wide" role="group">${opts.map(([v, l]) =>
    `<button data-set="${name}" data-val="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</span>`;
  $('#info').innerHTML = `
    <div class="week-head">
      <div class="eyebrow">Einstellungen & Info</div>
      <h1 class="h1">Restlos Lecker</h1>
      <p class="lead">Einmal einkaufen, drei Rezepte plus Reste-Tag – schnell, saisonal und familientauglich.</p>
    </div>
    <div class="card panel settings">
      <h2 class="h2">Einstellungen</h2>
      <div class="set-row"><div><b>Personen</b><p class="small">Erwachsene Portionen – Mengen und Einkaufsliste rechnen sich um.</p></div>
        <span class="stat persons"><button data-persons="-1" aria-label="Eine Person weniger">−</button><span>${s.persons}</span><button data-persons="1" aria-label="Eine Person mehr">+</button></span></div>
      <div class="set-row col"><div><b>Kind am Tisch</b><p class="small">Bestimmt die Hinweise zur Kinderportion.</p></div>
        ${seg('babyStage', [['none', 'Aus'], ['6-9', '6–9 M.'], ['10-12', '10–12 M.'], ['1-3', '1–3 J.']], s.babyStage)}</div>
      <div class="set-row"><div><b>Vegetarisch kochen</b><p class="small">Fleisch und Fisch werden durch passende Alternativen ersetzt – auch auf der Einkaufsliste.</p></div>
        <button class="switch" role="switch" aria-checked="${s.veggie}" data-toggle="veggie"><span></span><span class="sr-only">Vegetarisch</span></button></div>
      <div class="set-row col"><div><b>Allergien & Unverträglichkeiten</b><p class="small">Betroffene Rezepte werden markiert, mit Tipps zum Ersetzen.</p></div>
        <div class="tags" style="justify-content:flex-start">${Object.entries(ALLERGENS).map(([k, [l]]) =>
          `<button class="tag" data-allergy="${k}" aria-pressed="${s.allergies.includes(k)}">${l}</button>`).join('')}</div></div>
      <div class="set-row col"><div><b>Design</b></div>${seg('theme', [['system', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']], s.theme)}</div>
    </div>
    <div class="card panel prose">
      <h3 style="margin-top:0">So funktioniert’s</h3>
      <ul>
        <li><b>Woche wählen:</b> Pfeile oben zum Blättern, Tipp auf die Mitte zeigt alle Monate. Punkte zeigen, wie viele Gerichte schon gekocht sind.</li>
        <li><b>Einkaufen:</b> Alles, was diese Woche frisch dazukommt. Im Vorrat markierst du, was schon da ist. Der Grundvorrat (Öl, Eier, Zwiebeln …) wird vorausgesetzt.</li>
        <li><b>Frische-Reihenfolge:</b> Kocht möglichst von Tag 1 bis 5. Fleisch und Fisch für später werden eingefroren – Erinnerungen sagen euch, wann ihr etwas auftauen müsst.</li>
        <li><b>Kochmodus:</b> Schritte antippen zum Abhaken, Zeitangaben starten einen Timer, „Bildschirm anlassen“ hält das Handy wach.</li>
        <li><b>Gekocht:</b> Nach dem Essen „Gericht gekocht“ tippen und bewerten. „Nochmal kochen“ setzt ein Rezept zurück, die Bewertung bleibt.</li>
        <li><b>Notizen:</b> Unten in jedem Rezept festhalten, was ihr ändern würdet – mit schnellen Hinweisen wie „Fürs Baby zu hart“. Alle Notizen stehen im Tab „Favoriten“ und lassen sich dort über „Feedback teilen“ als Text verschicken.</li>
        <li><b>Kniffe:</b> Alle Küchen-Kniffe und Grundtechniken findest du im Tab „Kniffe“ – zum Nachlesen und Abhaken.</li>
        <li><b>Reihenfolge ändern:</b> Rezept am Griff ⋮⋮ gedrückt halten und verschieben.</li>
      </ul>
      <div class="row-btns"><button class="tool-btn" data-action="intro">👋 Einführung nochmal ansehen</button></div>
      <h3>👶 Kinder am Familientisch</h3>
      <ul>
        <li>Ein blauer Hinweis zeigt, wann die Kinderportion abgenommen wird – <b>bevor</b> gesalzen und gewürzt wird. Blau markierte Zutaten sind nichts fürs Kind.</li>
        <li><b>Im 1. Lebensjahr</b> kein Salz, kein Zucker und keine scharfen Gewürze – also auch keine Brühe, Sojasauce oder Wurst und nur wenig salzigen Käse.</li>
        <li><b>Kein Honig, Ahorn- oder Maissirup vor dem 1. Geburtstag:</b> Sie können Sporen enthalten, die Säuglingsbotulismus auslösen.</li>
        <li><b>Eier nur durcherhitzt</b> – am besten hart gekocht oder verbacken. Die Leitlinie zur Allergievorbeugung empfiehlt, durcherhitztes Ei schon mit der Beikost einzuführen und regelmäßig zu geben.</li>
        <li><b>Fleisch und Fisch immer vollständig durchgaren</b>, Fisch gründlich auf Gräten prüfen. Kein roher oder kalt geräucherter Fisch (z. B. Matjes, Räucherlachs), keine Rohmilchprodukte – lange gereifter Hartkäse wie Grana Padano ist die Ausnahme. Große Raubfische wie Thunfisch oder Schwertfisch meiden.</li>
        <li><b>Keine ganzen Nüsse oder Erdnüsse bis etwa 4 Jahre</b> – sie sind eine der häufigsten Ursachen für gefährliches Verschlucken. Fein gemahlen sind Nüsse in Ordnung, Nussmus nur dünn oder verdünnt. Bei Neurodermitis oder bekannter Allergie Erdnuss vorher ärztlich besprechen.</li>
        <li><b>Reis abwechseln:</b> Reis enthält vergleichsweise viel Arsen. Fürs Kind lieber nicht täglich, sondern im Wechsel mit Kartoffeln, Nudeln, Hirse oder Couscous.</li>
        <li><b>Nitratreiches Gemüse</b> (Spinat, Mangold, Rote Bete, Fenchel, Kohlrabi) fürs Baby frisch zubereiten, nicht lange warmhalten und nicht erneut aufwärmen.</li>
        <li><b>Kuhmilch:</b> Im 1. Lebensjahr laut Netzwerk Gesund ins Leben vor allem im Milch-Getreide-Brei; als Getränk erst gegen Ende des 1. Lebensjahres. Kleine Mengen im Familienessen (Püree, Sauce) am besten mit Hebamme oder Kinderarztpraxis abstimmen.</li>
        <li>Reste fürs Kind schnell abkühlen, höchstens einen Tag aufbewahren und nur einmal aufwärmen.</li>
        <li>Die Hinweise ersetzen keine Beratung durch Kinderarzt, Kinderärztin oder Hebamme.</li>
      </ul>
      <p class="small">Quellen: <a href="https://www.bfr.bund.de/fragen-und-antworten/thema/selten-aber-vermeidbar-fragen-und-antworten-zum-botulismus" target="_blank" rel="noopener">BfR – Botulismus</a> ·
        <a href="https://www.bfr.bund.de/presseinformation/erstickungsgefahr-von-kleinkindern-durch-nuesse/" target="_blank" rel="noopener">BfR – Nüsse</a> ·
        <a href="https://www.bfr.bund.de/presseinformation/reis-und-reisprodukte-enthalten-viel-anorganisches-arsen/" target="_blank" rel="noopener">BfR – Arsen in Reis</a> ·
        <a href="https://register.awmf.org/assets/guidelines/061-016l_S3_Allergiepraevention_2022-11.pdf" target="_blank" rel="noopener">S3-Leitlinie Allergieprävention</a> ·
        <a href="https://www.gesund-ins-leben.de" target="_blank" rel="noopener">Netzwerk Gesund ins Leben</a> ·
        <a href="https://www.gesundheit.gv.at/leben/eltern/baby/baby-ernaehrung1" target="_blank" rel="noopener">gesundheit.gv.at</a></p>
      <h3>Preise & Allergene</h3>
      <p>${esc(plan.priceNote)} Der Grundvorrat ist nicht eingerechnet.</p>
      <p>Allergene werden automatisch aus den Zutaten erkannt. Fertigprodukte wie Brühe, Gnocchi oder Brot können weitere Allergene oder Spuren enthalten – bitte die Verpackung prüfen.</p>
    </div>
    <div class="card panel prose">
      <h3 style="margin-top:0">Deine Daten</h3>
      <p>Bewertungen, Listen und Einstellungen werden nur auf diesem Gerät gespeichert. ${persisted === true ? '✅ Der Speicher ist als dauerhaft markiert.' : persisted === false ? 'Der Browser kann den Speicher bei Platzmangel leeren – eine Sicherung schadet nicht.' : ''}</p>
      <div class="row-btns">
        <button class="tool-btn" data-action="export">⬇️ Sicherung herunterladen</button>
        <button class="tool-btn" data-action="import">⬆️ Sicherung laden</button>
        <input type="file" id="importFile" accept="application/json,.json" hidden>
      </div>
      <p class="small" style="margin-top:10px">Version ${APP_VERSION}</p>
    </div>`;
}
function onInfoClick(e) {
  const p = e.target.closest('[data-persons]');
  if (p) { changePersons(+p.dataset.persons); renderInfo(); return; }
  const set = e.target.closest('[data-set]');
  if (set) {
    const k = set.dataset.set;
    const v = set.dataset.val;
    S()[k] = v;
    if (k === 'babyStage' && v !== 'none') S().lastStage = v;
    if (k === 'theme') applyTheme();
    save(); vibe(8); updateBabyButton(); renderInfo(); renderRecipes();
    return;
  }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { S()[tg.dataset.toggle] = !S()[tg.dataset.toggle]; save(); vibe(8); renderInfo(); renderRecipes(); return; }
  const al = e.target.closest('[data-allergy]');
  if (al) {
    const k = al.dataset.allergy;
    S().allergies = S().allergies.includes(k) ? S().allergies.filter(x => x !== k) : [...S().allergies, k];
    save(); vibe(8); renderInfo(); renderRecipes();
    return;
  }
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'intro') openIntro();
  if (btn.dataset.action === 'export') exportData();
  if (btn.dataset.action === 'import') $('#importFile').click();
}
function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'wochentopf', exported: new Date().toISOString(), state }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `restlos-lecker-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Sicherung gespeichert');
}
function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const s = data && data.app === 'wochentopf' ? data.state : null;
      if (!s || s.v !== 2) throw new Error('Format');
      state = normalizeState(s);
      save();
      applyTheme();
      selectWeek(state.selectedWeek && weekById[state.selectedWeek] ? state.selectedWeek : week().id);
      updateBabyButton();
      renderInfo();
      toast('Sicherung geladen');
    } catch (e) { toast('Diese Datei ist keine Restlos-Lecker-Sicherung.'); }
  };
  reader.readAsText(file);
}

/* ---------- Navigation ---------- */
const VIEWS = ['rezepte', 'einkauf', 'kniffe', 'favoriten', 'info'];
function switchView(name) {
  currentView = name;
  VIEWS.forEach(v => { $(`#view-${v}`).hidden = v !== name; });
  $$('.tab').forEach(t => { if (t.dataset.view === name) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  $('#weekNav').hidden = !['rezepte', 'einkauf'].includes(name);
  if (name === 'einkauf') renderShopping();
  if (name === 'kniffe') renderLexikon();
  if (name === 'favoriten') renderFavorites();
  if (name === 'info') renderInfo();
  window.scrollTo(0, 0);
  try { history.replaceState(null, '', name === 'rezepte' ? location.pathname : `?view=${name}`); } catch (e) { /* egal */ }
}
function updateBabyButton() {
  const b = $('#babyToggle');
  b.setAttribute('aria-pressed', babyOn());
  $('span', b).textContent = babyOn() ? stage().short : 'Baby aus';
  b.setAttribute('aria-label', babyOn() ? `Kinder-Hinweise an: ${stage().label}. Ausschalten` : 'Kinder-Hinweise aus. Einschalten');
}

/* ---------- Start ---------- */
async function init() {
  applyTheme();
  try { await loadData(); }
  catch (e) {
    $('#meals').innerHTML = `<div class="card empty"><p><b>Rezepte konnten nicht geladen werden.</b></p><p class="small">Bist du offline? Beim ersten Start braucht die App einmal Internet. Danach funktioniert sie auch ohne.</p></div>`;
    return;
  }
  nowWeek = weekForDate();
  const keep = state.selectedWeek && weekById[state.selectedWeek] && (!nowWeek || state.selectedFor === nowWeek.id);
  state.selectedWeek = keep ? state.selectedWeek : (nowWeek ? nowWeek.id : weeks[0].id);
  updateBabyButton();
  selectWeek(state.selectedWeek);

  $('#weekNav').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.nav === 'prev') stepWeek(-1);
    else if (b.dataset.nav === 'next') stepWeek(1);
    else if (b.id === 'weekCurrent') openWeekSheet();
  });
  $('#weekSheet').addEventListener('click', e => {
    if (e.target.id === 'weekSheet' || e.target.closest('[data-sheet="close"]')) { closeWeekSheet(); return; }
    if (e.target.closest('#sheetToday') && nowWeek) { selectWeek(nowWeek.id); closeWeekSheet(); return; }
    const b = e.target.closest('[data-week]');
    if (b) { vibe(8); selectWeek(b.dataset.week); closeWeekSheet(); }
  });
  $('#weekHead').addEventListener('click', onWeekHeadClick);
  $('#meals').addEventListener('click', onMealsClick);
  $('#meals').addEventListener('input', onNoteInput);
  $('#meals').addEventListener('change', e => { if (e.target.matches('[data-note]')) { clearTimeout(noteTimer); save(); } });
  $('#shopping').addEventListener('click', onShoppingClick);
  $('#shopping').addEventListener('toggle', e => { if (e.target.matches('details.base')) baseOpen = e.target.open; }, true);
  $('#lexSearch').addEventListener('input', e => { lexQuery = e.target.value; renderLexikon(); });
  $('#lexList').addEventListener('click', onLexClick);
  $('#favorites').addEventListener('click', e => { if (e.target.closest('[data-action="share-feedback"]')) { shareFeedback(); return; } const b = e.target.closest('[data-fav]'); if (b) openMeal(b.dataset.fav); });
  $('#info').addEventListener('click', onInfoClick);
  $('#info').addEventListener('change', e => { if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]); });
  $('#intro').addEventListener('click', onIntroClick);
  $('.tab-bar').addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) { vibe(8); switchView(t.dataset.view); } });
  $('#timerBar').addEventListener('click', e => {
    const b = e.target.closest('[data-timer]');
    if (!b) return;
    const i = timers.findIndex(t => t.id === b.dataset.timer);
    if (i > -1) timers.splice(i, 1);
    renderTimers();
  });
  $('#babyToggle').addEventListener('click', () => {
    S().babyStage = babyOn() ? 'none' : (S().lastStage || '10-12');
    save();
    updateBabyButton();
    renderRecipes();
    toast(babyOn() ? `Kinder-Hinweise an (${stage().label}) – Alter unter „Info“ ändern` : 'Kinder-Hinweise aus');
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('#intro').hidden) closeIntro(true);
    else if (!$('#weekSheet').hidden) closeWeekSheet();
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  const v = new URLSearchParams(location.search).get('view');
  if (v && VIEWS.includes(v) && v !== 'rezepte') switchView(v);
  if (!state.onboarded) openIntro();
  if (state.migrated === 'neu') { state.migrated = 'ok'; save(); toast('Bewertungen und „gekocht“ aus der alten Kochbox übernommen'); }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* egal */ }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => { /* ohne Offline-Funktion */ });
    let shown = false;
    const offerReload = msg => { if (shown) return; shown = true; toast(msg, { label: 'Neu laden', run: () => location.reload() }); };
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) offerReload('Neue Version installiert'); });
    navigator.serviceWorker.addEventListener('message', e => {
      if (e.data && e.data.type === 'updated') offerReload(/bundle/.test(e.data.url) ? 'Neue oder geänderte Rezepte sind da' : 'Neue Version der App ist da');
    });
  });
}

document.addEventListener('DOMContentLoaded', init);
