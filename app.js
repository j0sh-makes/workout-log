'use strict';
const KEY = 'workout-log';
const COLORS = 8; // --c0 to --c7 in style.css
const app = document.getElementById('app');
const toastBox = document.getElementById('toast');

/* ---------- small helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmt = n => n.toLocaleString(undefined, { maximumFractionDigits: 2, useGrouping: false });
const round = n => Math.round(n * 10) / 10;
const LB = 0.45359237;
const inUnit = (w, from, to) => w === null || from === to ? w : round(from === 'lb' ? w * LB : w / LB);
const done = s => s.r > 0;

// Accepts 12.5 and 12,5. Returns null when empty and NaN when it isn't a usable number.
function readNumber(text, whole) {
  const t = text.trim().replace(',', '.');
  if (!t) return null;
  if (!(whole ? /^\d{1,4}$/ : /^\d{1,4}(\.\d{1,2})?$/).test(t)) return NaN;
  return Number(t);
}

/* ---------- saving ---------- */
let db = load();

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { /* storage is blocked */ }
  if (raw) {
    try { return clean(JSON.parse(raw)); }
    catch (e) { try { localStorage.setItem(KEY + '-damaged', raw); } catch (e2) { /* nothing more to do */ } }
  }
  return { v: 1, workouts: samples(), custom: [], units: { 'shoulder-press': 'lb' }, lastUnit: 'kg' };
}

function save(edited) {
  if (edited) edited.sample = false; // a sample you change becomes your own workout
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { toast('Could not save on this device'); return false; }
}

// Checks data from storage or a backup file, and throws if it isn't ours.
function clean(d) {
  if (!d || !Array.isArray(d.workouts) || !Array.isArray(d.custom)) throw new Error('Not a workout backup');
  const unit = u => u === 'lb' ? 'lb' : 'kg';
  const num = n => typeof n === 'number' && isFinite(n) && n >= 0 ? n : null;
  const out = { v: 1, custom: [], workouts: [], units: {}, lastUnit: unit(d.lastUnit) };
  for (const c of d.custom) out.custom.push({ id: String(c.id), name: String(c.name), part: PARTS.includes(c.part) ? c.part : PARTS[0] });
  const known = new Set([...BANK, ...out.custom].map(e => e.id));
  for (const w of d.workouts) {
    if (!/^\d{4}-\d\d-\d\d$/.test(w.date) || !Array.isArray(w.items)) throw new Error('Not a workout backup');
    out.workouts.push({
      id: String(w.id), date: w.date, name: String(w.name || ''), created: num(w.created) || 0, sample: !!w.sample,
      items: w.items.filter(i => known.has(i.ex) && Array.isArray(i.sets)).map(i => ({ ex: i.ex, sets: i.sets.map(s => ({ w: num(s.w), r: num(s.r), u: unit(s.u) })) }))
    });
  }
  for (const [k, u] of Object.entries(d.units || {})) if (known.has(k)) out.units[k] = unit(u);
  return out;
}

function samples() {
  const today = new Date(), list = [];
  const add = (ago, name, items) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ago);
    list.push({ id: uid(), date: iso(d), name, created: list.length, sample: true,
      items: items.map(([ex, u, sets]) => ({ ex, sets: sets.map(([w, r]) => ({ w, r, u })) })) });
  };
  const lower = [
    [[90, 8], [90, 8], [90, 7]], [[90, 9], [90, 8], [90, 8]], [[95, 8], [95, 7], [90, 8]], [[95, 8], [95, 8], [95, 8]], [[100, 8], [100, 7], [95, 8]]];
  const press = [
    [[170, 8], [170, 8], [170, 7]], [[170, 9], [170, 8], [170, 8]], [[175, 8], [175, 8], [175, 7]], [[180, 8], [180, 7], [175, 8]], [[185, 8], [185, 7], [180, 8]]];
  [30, 23, 16, 9, 2].forEach((ago, i) => add(ago, 'Lower 1: Glute', [
    ['hip-thrust', 'kg', lower[i]], ['leg-press', 'kg', press[i]],
    ['bulgarian-split-squat', 'kg', i < 2 ? [[22, 8], [22, 8], [22, 7 + i]] : [[24, 8], [24, 8], [24, 5 + i]]]]));
  const shoulder = [[[45, 8], [45, 8], [45, 7]], [[45, 9], [45, 8], [45, 8]], [[50, 5], [50, 5], [45, 8], [45, 8]]];
  [18, 11, 4].forEach((ago, i) => add(ago, 'Chest and shoulders', [
    ['shoulder-press', 'lb', shoulder[i]], ['pec-fly', 'kg', [[18, 9 + i], [18, 9 + i], [18, 9]]],
    ['pushdowns', 'kg', [[12.5 + (i > 1 ? 2.5 : 0), 10], [12.5, 10 + i], [12.5, 10]]]]));
  return list;
}

/* ---------- looking things up ---------- */
const exercise = id => BANK.find(e => e.id === id) || db.custom.find(e => e.id === id);
const workout = id => db.workouts.find(w => w.id === id);
const inOrder = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.created - b.created;
const unitOf = ex => db.units[ex] || db.lastUnit;
const logged = w => w.items.some(i => i.sets.some(done));

// Every workout with this exercise, oldest first, up to and including workout w.
function history(ex, w) {
  return db.workouts.filter(o => inOrder(o, w) <= 0 && o.items.some(i => i.ex === ex)).sort(inOrder)
    .map(o => ({ id: o.id, date: o.date, sets: o.items.find(i => i.ex === ex).sets.filter(done) }))
    .filter(o => o.sets.length);
}
function lastTime(ex, w) {
  const h = history(ex, w).filter(o => o.id !== w.id);
  return h.length ? h[h.length - 1].sets : [];
}

/* ---------- the graph ---------- */
function chart(ex, w) {
  const days = history(ex, w), unit = unitOf(ex);
  if (!days.length) return '';
  const long = days.some(d => d.sets.some(o => o.w !== null && fmt(inUnit(o.w, o.u, unit)).length > 4));
  const STEP = long ? 44 : 34, GAP = 26, H = 98, TOP = 30, BOTTOM = 82;
  let x = 22;
  const dots = [], marks = [], colorOf = new Map();
  days.forEach((d, day) => {
    const from = x;
    for (const s of d.sets) {
      const kg = inUnit(s.w, s.u, unit);
      if (kg !== null && !colorOf.has(kg)) colorOf.set(kg, `var(--c${colorOf.size % COLORS})`);
      dots.push({ x, day, w: kg, r: s.r, c: kg === null ? 'var(--c0)' : colorOf.get(kg) });
      x += STEP;
    }
    marks.push({ x: (from + x - STEP) / 2, text: toDate(d.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), from: from - 20, wide: x - STEP - from + 40, now: d.id === w.id });
    x += GAP;
  });
  const width = Math.max(x - GAP - STEP + 22, 60);
  const plot = (key, dated) => {
    const pts = dots.filter(d => d[key] !== null), vals = pts.map(d => d[key]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const y = v => hi === lo ? (TOP + BOTTOM) / 2 : BOTTOM - (v - lo) / (hi - lo) * (BOTTOM - TOP);
    let lines = '', circles = '';
    pts.forEach((p, i) => {
      const q = pts[i - 1];
      if (q && q.day === p.day) lines += `<line x1="${q.x}" y1="${y(q[key])}" x2="${p.x}" y2="${y(p[key])}" style="stroke:${q.c === p.c ? p.c : 'var(--join)'}"/>`;
      circles += `<circle cx="${p.x}" cy="${y(p[key])}" r="3.5" style="fill:${p.c}"/><text${marks[p.day].now ? ' class="now-text"' : ''} x="${p.x}" y="${y(p[key]) - 10}">${fmt(p[key])}</text>`;
    });
    const dates = dated ? marks.map(m => `<text class="date${m.now ? ' now-text' : ''}" x="${m.x}" y="${H + 17}">${esc(m.text)}</text>`).join('') : '';
    const band = marks.filter(m => m.now).map(m => `<rect class="now-day" x="${m.from}" y="0" width="${m.wide}" height="${dated ? H + 26 : H}" rx="14"/>`).join('');
    const label = days.map((d, n) => `${marks[n].text}: ${pts.filter(p => p.day === n).map(p => fmt(p[key])).join(', ')}`).join('. ');
    return `<svg width="${width}" height="${dated ? H + 26 : H}" role="img" aria-label="${esc(label)}">${band}${lines}${circles}${dates}</svg>`;
  };
  const weights = dots.some(d => d.w !== null) ? `<h4>Weight (${unit})</h4>${plot('w', false)}` : '';
  return `<div class="chart" tabindex="0" aria-label="Progress graph">${weights}<h4>${exercise(ex).reps || 'Reps'}</h4>${plot('r', true)}</div>`;
}

function drawChart(card, ex, w) {
  const box = card.querySelector('.chart-box');
  box.innerHTML = chart(ex, w);
  const c = box.firstElementChild;
  if (c) c.scrollLeft = c.scrollWidth;
}

/* ---------- log page ---------- */
function logPage() {
  const now = new Date(), today = iso(now);
  const monday = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7));
  const counted = db.workouts.filter(w => logged(w) && w.date <= today);
  const month = counted.filter(w => w.date.slice(0, 7) === today.slice(0, 7)).length;
  const week = counted.filter(w => w.date >= monday).length;
  const groups = new Map();
  for (const w of [...db.workouts].sort(inOrder).reverse()) {
    const k = w.date.slice(0, 7);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(w);
  }
  const first = toDate(monday), strip = [0, 1, 2, 3, 4, 5, 6].map(n => {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + n), on = counted.some(w => w.date === iso(d));
    return `<span class="${on ? 'on' : ''}${iso(d) === today ? ' now' : ''}">${esc(d.toLocaleDateString(undefined, { weekday: 'narrow' }))}<i></i></span>`;
  }).join('');
  let html = `<div class="top"><h1>Log</h1><button class="link" data-go="#/backup">Backup</button></div>
    <div class="hero"><div class="counts"><div><b>${week}</b><span>this week</span></div><div><b>${month}</b><span>this month</span></div></div>
    <div class="week" aria-hidden="true">${strip}</div><button class="main wide" data-do="start">Start workout</button></div>`;
  if (db.workouts.some(w => w.sample)) html += `<div class="card sample"><span>These are sample workouts</span><button class="link" data-do="clear-samples">Remove</button></div>`;
  if (!db.workouts.length) html += `<p class="empty">Your workouts will appear here.</p>`;
  for (const [k, list] of groups) {
    const n = list.filter(logged).length;
    html += `<h2 class="month"><span>${esc(toDate(k + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}</span><span>${n} workout${n === 1 ? '' : 's'}</span></h2><div class="card log">`;
    for (const w of list) {
      const d = toDate(w.date);
      const lines = w.items.map(i => { const c = i.sets.filter(done).length; return `<small>${c ? c + 'x ' : ''}${esc(exercise(i.ex).name)}</small>`; }).join('');
      html += `<button data-go="#/w/${esc(w.id)}"><span class="day">${esc(d.toLocaleDateString(undefined, { weekday: 'short' }))}<b>${d.getDate()}</b></span><span><strong>${esc(w.name || 'Workout')}</strong>${lines}</span></button>`;
    }
    html += '</div>';
  }
  app.innerHTML = html;
}

/* ---------- workout page ---------- */
function workoutPage(w) {
  app.innerHTML = `<div class="top"><button class="link" data-do="delete-workout">Delete</button><button class="main" data-go="#/">Done</button></div>
    <div class="meta"><input class="name" data-field="name" aria-label="Workout name" placeholder="Workout name" maxlength="60" value="${esc(w.name)}">
    <input type="date" data-field="date" aria-label="Date" value="${w.date}"></div>
    ${w.items.map((i, n) => `<section class="card" data-item="${n}"></section>`).join('')}
    <button class="main wide" data-go="#/add/${esc(w.id)}">Add exercise</button>`;
  w.items.forEach((i, n) => drawItem(w, n));
}

function drawItem(w, n) {
  const item = w.items[n], ex = exercise(item.ex), unit = unitOf(item.ex), last = lastTime(item.ex, w);
  const card = app.querySelector(`[data-item="${n}"]`), repsName = ex.reps || 'Reps';
  card.innerHTML = `<div class="ex-head">${iconSvg(ex)}<h3>${esc(ex.name)}</h3><button class="x" data-do="delete-item" aria-label="Remove ${esc(ex.name)}">×</button></div>
    <div class="row names"><span></span><span style="text-align:center">Weight <button class="unit" data-do="unit" aria-label="Weight in ${unit}. Tap to change.">${unit}</button></span><span style="text-align:center">${repsName}</span><span></span></div>
    ${item.sets.map((s, k) => {
      const p = last[k], hintW = p && p.w !== null ? fmt(inUnit(p.w, p.u, unit)) : '', hintR = p ? fmt(p.r) : '';
      return `<div class="row" data-set="${k}"><span class="n">${k + 1}</span>
        <input data-num="w" inputmode="decimal" autocomplete="off" aria-label="Set ${k + 1} weight" placeholder="${hintW}" value="${s.w === null ? '' : fmt(s.w)}">
        <input data-num="r" inputmode="numeric" autocomplete="off" aria-label="Set ${k + 1} ${repsName.toLowerCase()}" placeholder="${hintR}" value="${s.r === null ? '' : fmt(s.r)}">
        <button class="x" data-do="delete-set" aria-label="Remove set ${k + 1}">×</button></div>`;
    }).join('')}
    <button class="link" data-do="add-set">+ Add set</button><div class="chart-box"></div>`;
  drawChart(card, item.ex, w);
}

/* ---------- exercise bank ---------- */
let filter = { text: '', part: '' };
function bankPage(w) {
  filter = { text: '', part: '' };
  app.innerHTML = `<div class="top"><button class="link" data-go="#/w/${esc(w.id)}">Cancel</button><button class="link" data-do="new-exercise">+ New exercise</button></div>
    <input class="search" type="search" placeholder="Search exercises" aria-label="Search exercises" autocomplete="off">
    <div class="chips">${['', ...PARTS].map(p => `<button data-part="${p}" aria-pressed="${!p}">${p || 'All'}</button>`).join('')}</div>
    <div id="new"></div><div id="bank"></div>`;
  drawBank();
}
function drawBank() {
  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
  const all = [...BANK, ...db.custom].filter(e => (!filter.part || e.part === filter.part) && words.every(t => e.name.toLowerCase().includes(t)));
  document.getElementById('bank').innerHTML = PARTS.map(p => {
    const list = all.filter(e => e.part === p).sort((a, b) => a.name.localeCompare(b.name));
    return list.length ? `<h2>${p}</h2><div class="card bank">${list.map(e => `<button data-pick="${esc(e.id)}">${iconSvg(e)}<span>${esc(e.name)}</span></button>`).join('')}</div>` : '';
  }).join('') || `<p class="empty">Not in the bank yet.<br><button class="link" data-do="new-exercise">+ New exercise</button></p>`;
}
function newExerciseForm() {
  document.getElementById('new').innerHTML = `<form class="card" style="margin-top:14px"><label>Name<input name="name" maxlength="60" required autocomplete="off" value="${esc(filter.text)}"></label>
    <label>Body part<select name="part">${PARTS.map(p => `<option${p === filter.part ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
    <button class="main wide">Add</button></form>`;
  document.querySelector('#new input').focus();
}
function pick(w, id) {
  let n = w.items.findIndex(i => i.ex === id);
  if (n < 0) {
    const count = lastTime(id, w).length || 3, u = unitOf(id);
    n = w.items.push({ ex: id, sets: Array.from({ length: count }, () => ({ w: null, r: null, u })) }) - 1;
    db.units[id] = u;
    save(w);
  }
  showItem = n;
  go(`#/w/${w.id}`);
}

/* ---------- backup page ---------- */
function backupPage() {
  app.innerHTML = `<div class="top"><button class="link" data-go="#/">‹ Log</button></div><h1 style="margin-bottom:16px">Backup</h1>
    <div class="card"><p>Your workouts are only on this device. Save a copy now and then.</p><button class="main wide" data-do="backup">Save a copy</button></div>
    <div class="card"><p>Open a saved copy. It replaces what is here now.</p><button class="link" data-do="restore">Choose file</button><input type="file" id="file" accept=".json,application/json" hidden></div>`;
}
async function backup() {
  const file = new File([JSON.stringify(db, null, 1)], `workouts-${iso(new Date())}.json`, { type: 'application/json' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast('Copy saved');
}
async function restore(file) {
  let next;
  try { next = clean(JSON.parse(await file.text())); } catch (e) { return toast('That file is not a workout backup'); }
  undoable('Copy opened', () => { db = next; });
  go('#/');
}

/* ---------- undo message ---------- */
let toastTimer;
function toast(text, undo) {
  toastBox.textContent = text;
  if (undo) {
    const b = document.createElement('button');
    b.textContent = 'Undo';
    b.onclick = () => { toastBox.hidden = true; undo(); };
    toastBox.append(b);
  }
  toastBox.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastBox.hidden = true; }, undo ? 8000 : 4000);
}
function undoable(text, change) {
  const before = JSON.stringify(db), page = location.hash;
  change();
  if (save()) toast(text, () => { db = clean(JSON.parse(before)); save(); go(page); });
}

/* ---------- moving between pages ---------- */
let showItem = null;
function go(hash) { if (location.hash === hash || (!location.hash && hash === '#/')) render(); else location.hash = hash; }
function render() {
  const [, page, id] = location.hash.split('/');
  // Opening a workout and leaving it empty shouldn't add it to the log.
  const kept = db.workouts.filter(w => w.items.length || w.name || w.id === id);
  if (kept.length !== db.workouts.length) { db.workouts = kept; save(); }
  const w = id && workout(id);
  if (page === 'w' && w) workoutPage(w);
  else if (page === 'add' && w) bankPage(w);
  else if (page === 'backup') backupPage();
  else logPage();
  scrollTo(0, 0);
  if (page === 'w' && showItem !== null) { const c = app.querySelector(`[data-item="${showItem}"]`); if (c) c.scrollIntoView(); }
  showItem = null;
}
const current = () => workout(location.hash.split('/')[2]);

/* ---------- taps and typing ---------- */
app.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.go) return go(b.dataset.go);
  const w = current();
  if (b.dataset.pick) return pick(w, b.dataset.pick);
  if (b.dataset.part !== undefined) {
    filter.part = b.dataset.part;
    app.querySelectorAll('[data-part]').forEach(c => c.setAttribute('aria-pressed', c === b));
    return drawBank();
  }
  const card = b.closest('[data-item]'), n = card && Number(card.dataset.item), item = card && w.items[n];
  const row = b.closest('[data-set]'), k = row && Number(row.dataset.set);
  switch (b.dataset.do) {
    case 'start': {
      const x = { id: uid(), date: iso(new Date()), name: '', created: Date.now(), sample: false, items: [] };
      db.workouts.push(x); save(); return go(`#/w/${x.id}`);
    }
    case 'clear-samples': undoable('Samples removed', () => { db.workouts = db.workouts.filter(x => !x.sample); }); return render();
    case 'delete-workout': undoable('Workout deleted', () => { db.workouts = db.workouts.filter(x => x !== w); }); return go('#/');
    case 'delete-item': undoable('Exercise removed', () => { w.items.splice(n, 1); }); return workoutPage(w);
    case 'delete-set': undoable('Set removed', () => { item.sets.splice(k, 1); }); return drawItem(w, n);
    case 'add-set': {
      item.sets.push({ w: null, r: null, u: unitOf(item.ex) }); save(w); drawItem(w, n);
      return card.querySelector(`[data-set="${item.sets.length - 1}"] input`).focus();
    }
    case 'unit': {
      const u = unitOf(item.ex) === 'kg' ? 'lb' : 'kg';
      db.units[item.ex] = db.lastUnit = u;
      item.sets.forEach(s => { s.u = u; });
      save(w); return drawItem(w, n);
    }
    case 'new-exercise': return newExerciseForm();
    case 'backup': return backup();
    case 'restore': return document.getElementById('file').click();
  }
});

app.addEventListener('input', e => {
  const t = e.target;
  if (t.classList.contains('search')) { filter.text = t.value.trim(); return drawBank(); }
  const w = current();
  if (t.dataset.field === 'name') { w.name = t.value; save(w); }
  if (t.dataset.num) {
    const s = w.items[t.closest('[data-item]').dataset.item].sets[t.closest('[data-set]').dataset.set];
    const v = readNumber(t.value, t.dataset.num === 'r');
    s[t.dataset.num] = Number.isNaN(v) ? null : v;
    if (!Number.isNaN(v)) t.removeAttribute('aria-invalid');
    save(w);
  }
});

app.addEventListener('change', e => {
  const t = e.target, w = current();
  if (t.id === 'file' && t.files[0]) return restore(t.files[0]);
  if (t.dataset.field === 'date') {
    if (t.value) { w.date = t.value; save(w); w.items.forEach((i, n) => drawItem(w, n)); } else t.value = w.date;
  }
  if (t.dataset.num) {
    const card = t.closest('[data-item]'), row = t.closest('[data-set]'), item = w.items[card.dataset.item], s = item.sets[row.dataset.set];
    if (Number.isNaN(readNumber(t.value, t.dataset.num === 'r'))) t.setAttribute('aria-invalid', 'true');
    // Reps typed but weight left alone: use the dim weight from last time.
    const wBox = row.querySelector('[data-num="w"]');
    if (t.dataset.num === 'r' && done(s) && !wBox.value && wBox.placeholder) {
      s.w = readNumber(wBox.placeholder); wBox.value = wBox.placeholder; save();
    }
    drawChart(card, item.ex, w);
  }
});

app.addEventListener('submit', e => {
  e.preventDefault();
  const name = e.target.name.value.trim(), part = e.target.part.value;
  if (!name) return;
  let ex = [...BANK, ...db.custom].find(x => x.name.toLowerCase() === name.toLowerCase());
  if (!ex) { ex = { id: 'my-' + uid(), name, part }; db.custom.push(ex); save(); }
  pick(current(), ex.id);
});

addEventListener('hashchange', render);
save();
render();
