/* Restlos Lecker – Familienküche
 * Alle Daten liegen in data/plan.json und data/weeks/*.json.
 * Der Zustand (gekocht, Bewertungen, Listen) liegt unter einem einzigen Schlüssel im localStorage.
 */
'use strict';

const STORE_KEY = 'wochentopf.v2'; // interner Name bleibt, damit gespeicherte Daten erhalten bleiben
const APP_VERSION = '3.2.0';
const TAGS = ['😋 Geschmacks-Hit', '🧘 Entspannt gekocht', '⚡ Ruckzuck fertig', '👶 Baby-Liebling'];
const MONTH_SHORT = { 1: 'Jan', 2: 'Feb', 3: 'Mär', 4: 'Apr', 5: 'Mai', 6: 'Jun', 7: 'Jul', 8: 'Aug', 9: 'Sep', 10: 'Okt', 11: 'Nov', 12: 'Dez' };
const TYPE = { veggie: ['🥕', 'Veggie'], fleisch: ['🥩', 'Fleisch'], fisch: ['🐟', 'Fisch'] };

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (id, cls = 'icon') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function vibe(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* egal */ } }

/* ---------- Zustand ---------- */
function defaultState() {
  return { v: 2, selectedWeek: null, selectedFor: null, babyMode: true, ratings: {}, cooked: {}, order: {}, steps: {}, checked: {}, pantry: {}, base: {} };
}

// Übernimmt Bewertungen, „gekocht“ und Reihenfolge aus der alten Hello-Home-Kochbox (Schlüssel hh_*).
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
  } catch (e) { /* alte Daten unlesbar – dann eben frisch */ }
}

function loadState() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { s = null; }
  if (!s) { s = defaultState(); migrateLegacy(s); }
  return Object.assign(defaultState(), s);
}
let state = loadState();
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  catch (e) { toast('Speichern nicht möglich – ist der Speicher voll?'); }
}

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
  const res = await fetch('data/plan.json');
  if (!res.ok) throw new Error('plan');
  plan = await res.json();
  weeks = await Promise.all(plan.weeks.map(id =>
    fetch(`data/weeks/${id}.json`).then(r => { if (!r.ok) throw new Error(id); return r.json(); })));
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
// Preise in den Daten sind nur die Rechenbasis – angezeigt wird eine grobe Spanne.
const weekCost = w => w.shopping.reduce((s, i) => s + i.price, 0);
const weekCostBio = w => w.shopping.reduce((s, i) => s + i.price * ((plan.bioFactor || {})[i.section] || 1.5), 0);
function priceSpan(sum) {
  const r = plan.priceRange || { low: 0.9, high: 1.15 };
  let lo = Math.floor(sum * r.low);
  let hi = Math.ceil(sum * r.high);
  if (hi - lo < 2) hi = lo + 2;
  return `${lo}–${hi} €`;
}

function orderedMeals(w) {
  const ids = (state.order[w.id] || []).filter(id => w.meals.some(m => m.id === id));
  w.meals.forEach(m => { if (!ids.includes(m.id)) ids.push(m.id); });
  return ids.map(id => w.meals.find(m => m.id === id));
}

/* ---------- Toast ---------- */
let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action.label)}</button>` : '');
  if (action) $('button', el).onclick = () => { el.classList.remove('show'); action.run(); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 8000 : 2800);
}

/* ---------- Wochenauswahl ---------- */
function renderWeekSelector() {
  const el = $('#weekSelector');
  el.innerHTML = weeks.map(w => {
    const active = w.id === state.selectedWeek;
    const isNow = nowWeek && w.id === nowWeek.id;
    return `<button class="week-chip ${active ? 'active' : ''}" data-week="${w.id}" aria-pressed="${active}">${MONTH_SHORT[w.monthNum]} · Woche ${w.week}${isNow ? '<span class="now" aria-hidden="true"></span><span class="sr-only"> (diese Woche)</span>' : ''}</button>`;
  }).join('');
  const act = $('.week-chip.active', el);
  if (act) act.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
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
  renderWeekSelector();
  renderRecipes();
  if (currentView === 'einkauf') renderShopping();
}

/* ---------- Rezepte ---------- */
function renderWeekHead() {
  const w = week();
  const cookedCount = w.meals.filter(m => state.cooked[m.id]).length;
  const cost = weekCost(w);
  $('#weekHead').innerHTML = `
    <div class="eyebrow">${esc(w.month)} · Woche ${w.week}${nowWeek && nowWeek.id === w.id ? ' · diese Woche' : ''}</div>
    <h1 class="h1" id="weekTitle">${esc(w.title)}</h1>
    <p class="lead">${esc(w.intro)}</p>
    <div class="week-stats">
      <span class="stat">🛒 ca. ${priceSpan(cost)}</span>
      <span class="stat">🌱 mit Bio ca. ${priceSpan(weekCostBio(w))}</span>
      <span class="stat">✓ ${cookedCount} von ${w.meals.length} gekocht</span>
    </div>`;
}

function minutesIn(text) {
  const out = [];
  const re = /(\d+)(?:\s*[–-]\s*(\d+))?\s*Min\./g;
  let m;
  while ((m = re.exec(text))) { const v = +(m[2] || m[1]); if (v >= 2 && !out.includes(v)) out.push(v); }
  return out;
}

function mealCardHTML(m) {
  const cooked = !!state.cooked[m.id];
  const open = openMeals.has(m.id);
  const r = state.ratings[m.id];
  const [emo, typeLabel] = TYPE[m.type];
  const badges = [
    `<span class="badge badge-${m.type}">${emo} ${typeLabel}</span>`,
    `<span class="badge badge-time">${icon('timer')} ${m.time} Min.</span>`,
    m.label === 'Highlight' ? '<span class="badge badge-highlight">✨ Highlight</span>' : '',
    m.label === 'Reste-Fest' ? '<span class="badge badge-highlight">♻️ Reste-Fest</span>' : '',
    r && r.stars ? `<span class="badge badge-rated">${'★'.repeat(r.stars)}</span>` : ''
  ].join('');
  return `
  <article class="card ${cooked ? 'is-cooked' : ''}" data-meal="${m.id}">
    <div class="meal-head">
      <button class="meal-toggle" data-action="toggle" aria-expanded="${open}" aria-controls="body-${m.id}">
        <span class="meal-toggle-text">
          <span class="day-label">Tag ${m.day} · ${esc(m.label)}</span>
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
  const baby = state.babyMode;
  const done = new Set(state.steps[m.id] || []);
  const cooked = !!state.cooked[m.id];
  const r = state.ratings[m.id] || {};
  const branchHint = `<div class="branch">🍼 <b>Jetzt die Baby-Portion abnehmen.</b> Ab hier wird gewürzt.</div>`;

  const ings = m.ingredients.map(i =>
    `<li class="ing ${baby && i.notForBaby ? 'not-baby' : ''}">${esc(i.text)}</li>`).join('');

  const steps = m.steps.map((s, i) => {
    const mins = minutesIn(s);
    const timers = mins.length ? `<div class="timer-btns">${mins.map(v =>
      `<button class="timer-btn" data-action="timer" data-min="${v}" data-step="${i + 1}">${icon('timer')} ${v} Min.</button>`).join('')}</div>` : '';
    return `<li class="step ${done.has(i) ? 'done' : ''}" data-step="${i}">
        <div style="flex:1">
          <button class="step-btn" data-action="step" data-step="${i}" aria-pressed="${done.has(i)}">
            <span class="step-num">${i + 1}</span><span class="step-text">${esc(s)}</span>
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
    <h3 class="section-title">Zutaten</h3>
    <ul class="ing-list" role="list" style="list-style:none">${ings}</ul>
    <h3 class="section-title">Zubereitung <span class="small" style="text-transform:none;letter-spacing:0;font-weight:400">– Schritt antippen zum Abhaken</span></h3>
    ${baby && m.babyAfterStep === 0 ? branchHint.replace('Jetzt die Baby-Portion abnehmen.', 'Baby-Portion separat zubereiten.').replace('Ab hier wird gewürzt.', 'Siehe Baby-Tipp unten.') : ''}
    <ol class="steps">${steps}</ol>
    <div class="note note-kniff"><strong>💡 Küchen-Kniff</strong>${esc(m.kniff)}</div>
    ${baby ? `<div class="note note-baby"><strong>👶 Baby am Familientisch</strong>${esc(m.baby)}</div>` : ''}
    <div class="cook-tools">
      <button class="tool-btn" data-action="wake" aria-pressed="${!!wakeLock}">${icon('sun')} Bildschirm anlassen</button>
      ${done.size ? `<button class="tool-btn" data-action="reset-steps">${icon('undo')} Schritte zurücksetzen</button>` : ''}
    </div>
    ${cooked
      ? `${rating}<button class="btn-secondary" data-action="cooked">Doch nicht gekocht</button>`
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
    handle: '.drag-handle',
    animation: 150,
    delay: 120,
    delayOnTouchOnly: true,
    onChoose: () => vibe(25),
    onEnd: () => {
      state.order[w.id] = $$('.card', el).map(c => c.dataset.meal);
      save();
      vibe(15);
    }
  });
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
      const li = btn.closest('.step');
      li.classList.toggle('done', set.has(i));
      btn.setAttribute('aria-pressed', set.has(i));
      if (set.size <= 1) rerenderMeal(id); // „Zurücksetzen“ ein-/ausblenden
      break;
    }
    case 'reset-steps':
      delete state.steps[id];
      save();
      rerenderMeal(id);
      break;
    case 'timer':
      startTimer(+btn.dataset.min, `${m.title.split(/[,:&]| mit /)[0].trim()} · Schritt ${btn.dataset.step}`);
      break;
    case 'wake':
      toggleWakeLock();
      break;
    case 'cooked': {
      const now = !state.cooked[id];
      if (now) state.cooked[id] = true; else delete state.cooked[id];
      save();
      vibe(now ? [20, 40, 20] : 15);
      openMeals.add(id);
      rerenderMeal(id);
      renderWeekHead();
      if (now) { rain(); toast('Guten Appetit! Magst du das Gericht bewerten?'); }
      break;
    }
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
    if (!t.ringing && now >= t.end) {
      t.ringing = true;
      vibe([300, 150, 300, 150, 300]);
      beep();
      toast(`⏰ ${t.label} – fertig!`);
    }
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
document.addEventListener('visibilitychange', () => {
  if (wantWake && document.visibilityState === 'visible' && !wakeLock) requestWake();
});

/* ---------- Einkaufen ---------- */
function shoppingItems(w) {
  const pantry = state.pantry[w.id] || {};
  const items = w.shopping.map(i => ({ key: 's:' + i.id, ...i }));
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
              ${i.fromPantry ? '<span class="item-note">aus dem Vorrat nachkaufen</span>' : ''}
              ${i.store ? `<span class="item-note store">❄️ ${esc(i.store)}</span>` : ''}
              ${i.tip ? `<span class="item-note">💡 ${esc(i.tip)}</span>` : ''}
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
    </div>
    <div class="card panel">
      <div class="panel-head">
        <h2 class="h2">Einkaufsliste</h2>
        <button class="share-btn" data-action="share">${icon('share')} Teilen</button>
      </div>
      <div class="progress" aria-hidden="true"><span style="width:${items.length ? (doneCount / items.length) * 100 : 0}%"></span></div>
      <p class="small">${doneCount} von ${items.length} erledigt · Wocheneinkauf ca. ${priceSpan(weekCost(w))}, mit Bio ca. ${priceSpan(weekCostBio(w))}</p>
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
  const sections = [...plan.sections, 'Grundvorrat'];
  let text = `🛒 Restlos Lecker – ${w.month}, Woche ${w.week} (${w.title})\n`;
  sections.forEach(sec => {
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
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const a = btn.dataset.action;
  if (a === 'check') toggleCheck(btn.dataset.key);
  else if (a === 'pantry') setPantry(btn.dataset.id, btn.dataset.status);
  else if (a === 'base') { baseOpen = true; if (state.base[btn.dataset.id]) delete state.base[btn.dataset.id]; else state.base[btn.dataset.id] = true; save(); renderShopping(); }
  else if (a === 'share') shareList();
}

/* ---------- Wischen (Einkaufsliste & Vorrat) ---------- */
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

/* ---------- Favoriten ---------- */
function renderFavorites() {
  const favs = Object.entries(state.ratings)
    .filter(([id, r]) => r.stars >= 4 && mealIndex[id])
    .sort((a, b) => b[1].stars - a[1].stars);
  const el = $('#favorites');
  if (!favs.length) {
    el.innerHTML = `<div class="card empty"><div style="font-size:2.2rem">⭐</div><p>Noch keine Favoriten.</p><p class="small">Bewerte gekochte Gerichte mit 4 oder 5 Sternen, dann tauchen sie hier auf.</p></div>`;
    return;
  }
  el.innerHTML = favs.map(([id, r]) => {
    const { meal, week: w } = mealIndex[id];
    return `<div class="card"><button class="fav" data-fav="${id}">
      <span style="flex:1;min-width:0">
        <span class="day-label">${esc(w.month)} · Woche ${w.week} · Tag ${meal.day}</span>
        <span class="meal-title" style="display:block">${esc(meal.title)}</span>
        <span class="fav-stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span>
        ${(r.tags || []).length ? `<span class="tags" style="justify-content:flex-start">${r.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>` : ''}
      </span>
      ${icon('chev', 'icon')}
    </button></div>`;
  }).join('');
}
function openFavorite(id) {
  const { week: w } = mealIndex[id];
  selectWeek(w.id, { openFirst: false });
  openMeals.add(id);
  switchView('rezepte');
  rerenderMeal(id);
  const card = $(`.card[data-meal="${id}"]`);
  if (card) card.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
}

/* ---------- Info & Datensicherung ---------- */
async function renderInfo() {
  let persisted = null;
  try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (e) { persisted = null; }
  $('#info').innerHTML = `
    <div class="week-head">
      <div class="eyebrow">Über die App</div>
      <h1 class="h1">Restlos Lecker</h1>
      <p class="lead">Einmal einkaufen, fünf Abende kochen – günstig, saisonal und familientauglich. Gerechnet für ${esc(plan.household)}.</p>
    </div>
    <div class="card panel prose">
      <h3>So funktioniert’s</h3>
      <ul>
        <li><b>Einkaufen:</b> Unter „Einkaufen“ steht alles, was diese Woche frisch dazukommt. Im Vorrat markierst du, was du schon hast. Die Grundvorrat-Basics (Öl, Eier, Zwiebeln …) setzen die Rezepte voraus.</li>
        <li><b>Frische-Reihenfolge:</b> Kocht möglichst von Tag 1 bis 5. Empfindliches wie Fisch und Hack kommt zuerst dran. Fleisch für später wird am Einkaufstag eingefroren – so reicht ein Einkauf pro Woche.</li>
        <li><b>Reste-Fest:</b> Tag 5 verwertet, was übrig ist. Die Mengen sind so geplant, dass kaum etwas wegfällt.</li>
        <li><b>Kochmodus:</b> Schritte antippen zum Abhaken, Zeitangaben starten einen Timer, und „Bildschirm anlassen“ verhindert, dass das Handy ausgeht.</li>
        <li><b>Reihenfolge ändern:</b> Rezept am Griff ⋮⋮ gedrückt halten und verschieben.</li>
      </ul>
      <h3>👶 Baby-Modus (10–12 Monate)</h3>
      <ul>
        <li>Ein blauer Hinweis zeigt, wann die Baby-Portion abgenommen wird – <b>bevor</b> gesalzen und gewürzt wird. Blau markierte Zutaten sind nichts fürs Baby.</li>
        <li>Kein Salz, keine Brühe oder Sojasauce, keine Wurst und nur wenig salzigen Käse.</li>
        <li>Kein Honig vor dem ersten Geburtstag.</li>
        <li>Fleisch, Fisch und Eier immer vollständig durchgaren, Fisch gründlich auf Gräten prüfen.</li>
        <li>Keine ganzen Nüsse, knusprigen Kichererbsen oder harte Rohkost – Verschluckungsgefahr. Gemahlene Nüsse sind in Ordnung, Nussmus nur verdünnt.</li>
        <li>Baby-Reste schnell abkühlen, höchstens einen Tag im Kühlschrank aufbewahren und nur einmal aufwärmen. Spinat und Rote Bete fürs Baby frisch zubereiten.</li>
        <li>Die Hinweise ersetzen keine Beratung durch Kinderarzt, Kinderärztin oder Hebamme.</li>
      </ul>
      <h3>Reste sicher aufbewahren</h3>
      <ul>
        <li>Gekochten Reis rasch abkühlen und höchstens einen Tag im Kühlschrank lagern.</li>
        <li>Eingefrorenes Fleisch und Fisch immer im Kühlschrank auftauen, nicht bei Zimmertemperatur.</li>
      </ul>
      <h3>Preise</h3>
      <p>${esc(plan.priceNote)} Der Grundvorrat ist nicht eingerechnet. Ein Wocheneinkauf reicht für 5 Abende mit 2 Erwachsenen, das Baby isst mit.</p>
    </div>
    <div class="card panel prose">
      <h3 style="margin-top:0">Deine Daten</h3>
      <p>Bewertungen, Listen und „gekocht“ werden nur auf diesem Gerät gespeichert. ${persisted === true ? '✅ Der Speicher ist als dauerhaft markiert.' : persisted === false ? 'Der Browser kann den Speicher bei Platzmangel leeren – eine Sicherung schadet nicht.' : ''}</p>
      <div class="row-btns">
        <button class="tool-btn" data-action="export">⬇️ Sicherung herunterladen</button>
        <button class="tool-btn" data-action="import">⬆️ Sicherung laden</button>
        <input type="file" id="importFile" accept="application/json,.json" hidden>
      </div>
      <p class="small" style="margin-top:10px">Version ${APP_VERSION}</p>
    </div>`;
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
      state = Object.assign(defaultState(), s);
      save();
      selectWeek(state.selectedWeek && weekById[state.selectedWeek] ? state.selectedWeek : week().id);
      updateBabyButton();
      toast('Sicherung geladen');
    } catch (e) { toast('Diese Datei ist keine Restlos-Lecker-Sicherung.'); }
  };
  reader.readAsText(file);
}
function onInfoClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'export') exportData();
  if (btn.dataset.action === 'import') $('#importFile').click();
}

/* ---------- Navigation ---------- */
function switchView(name) {
  currentView = name;
  ['rezepte', 'einkauf', 'favoriten', 'info'].forEach(v => { $(`#view-${v}`).hidden = v !== name; });
  $$('.tab').forEach(t => { if (t.dataset.view === name) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
  $('#weekSelector').hidden = name === 'favoriten' || name === 'info';
  if (name === 'einkauf') renderShopping();
  if (name === 'favoriten') renderFavorites();
  if (name === 'info') renderInfo();
  window.scrollTo(0, 0);
  try { history.replaceState(null, '', name === 'rezepte' ? location.pathname : `?view=${name}`); } catch (e) { /* egal */ }
}

function updateBabyButton() {
  const b = $('#babyToggle');
  b.setAttribute('aria-pressed', state.babyMode);
  $('span', b).textContent = state.babyMode ? 'Baby an' : 'Baby aus';
  b.setAttribute('aria-label', state.babyMode ? 'Baby-Modus ist an' : 'Baby-Modus ist aus');
}

/* ---------- Start ---------- */
async function init() {
  try {
    await loadData();
  } catch (e) {
    $('#meals').innerHTML = `<div class="card empty"><p><b>Rezepte konnten nicht geladen werden.</b></p><p class="small">Bist du offline? Beim ersten Start braucht die App einmal Internet. Danach funktioniert sie auch ohne.</p></div>`;
    return;
  }
  nowWeek = weekForDate();
  const keep = state.selectedWeek && weekById[state.selectedWeek] && (!nowWeek || state.selectedFor === nowWeek.id);
  state.selectedWeek = keep ? state.selectedWeek : (nowWeek ? nowWeek.id : weeks[0].id);

  updateBabyButton();
  selectWeek(state.selectedWeek);

  $('#weekSelector').addEventListener('click', e => { const b = e.target.closest('[data-week]'); if (b) { vibe(8); selectWeek(b.dataset.week); } });
  $('#meals').addEventListener('click', onMealsClick);
  $('#shopping').addEventListener('click', onShoppingClick);
  $('#shopping').addEventListener('toggle', e => { if (e.target.matches('details.base')) baseOpen = e.target.open; }, true);
  $('#favorites').addEventListener('click', e => { const b = e.target.closest('[data-fav]'); if (b) openFavorite(b.dataset.fav); });
  $('#info').addEventListener('click', onInfoClick);
  $('#info').addEventListener('change', e => { if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]); });
  $('.tab-bar').addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) { vibe(8); switchView(t.dataset.view); } });
  $('#timerBar').addEventListener('click', e => {
    const b = e.target.closest('[data-timer]');
    if (!b) return;
    const i = timers.findIndex(t => t.id === b.dataset.timer);
    if (i > -1) timers.splice(i, 1);
    renderTimers();
  });
  $('#babyToggle').addEventListener('click', () => {
    state.babyMode = !state.babyMode;
    save();
    updateBabyButton();
    renderRecipes();
    toast(state.babyMode ? 'Baby-Modus an: Hinweise zum Abzweigen werden gezeigt' : 'Baby-Modus aus');
  });

  const v = new URLSearchParams(location.search).get('view');
  if (v && ['einkauf', 'favoriten', 'info'].includes(v)) switchView(v);

  if (state.migrated === 'neu') {
    state.migrated = 'ok';
    save();
    toast('Bewertungen und „gekocht“ aus der alten Kochbox übernommen');
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* egal */ }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(() => { /* offline-Funktion fehlt dann */ });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) toast('Neue Version installiert', { label: 'Neu laden', run: () => location.reload() });
    });
  });
}

document.addEventListener('DOMContentLoaded', init);
