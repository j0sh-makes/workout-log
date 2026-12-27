'use strict';
// The app opens with made-up finished workouts, so the graphs have something to show.
// Adding ?blank to the address opens a separate, empty copy.
const BLANK = new URLSearchParams(location.search).has('blank');
const KEY = BLANK ? 'my-workouts' : 'example-log';
const COLORS = 8; // --c0 to --c7 in style.css
const HOUR = 3600000;
const NOTE_LENGTH = 120;
// The made-up workouts: weight x reps for each set, one group per week, oldest first.
const EXAMPLES = [
  { name: 'Lower body: glutes', daysAgo: 2, minutes: [58, 61, 57, 64], items: {
    'hip-thrust': '90x8 90x8 90x7 | 90x9 90x8 90x8 | 95x8 95x8 95x7 | 100x8 100x8 95x8 95x8',
    'bulgarian-split-squat': '22x8 22x8 22x7 | 22x9 22x8 22x8 | 24x8 24x7 22x8 | 24x8 24x8 24x8',
    'leg-press': '170x8 170x8 170x7 | 175x8 175x8 175x7 | 180x8 180x7 175x8 | 185x8 185x8 180x8',
    'glute-kickback': '10x10 10x10 10x9 | 10x12 10x11 10x10 | 12.5x8 12.5x8 10x11 | 12.5x10 12.5x9 12.5x8',
    'hip-abduction': '41x10 41x10 41x9 | 41x12 41x11 41x10 | 46x8 46x8 41x12 | 46x10 46x9 46x8' } },
  { name: 'Chest and shoulders', daysAgo: 4, minutes: [49, 55, 52, 56], items: {
    'incline-dumbbell-press': '12x10 12x9 12x8 | 12x10 12x10 12x9 | 14x8 14x8 12x10 | 14x9 14x8 14x8',
    'chest-press-machine': '20x10 20x10 20x8 | 20x12 20x10 20x10 | 23x8 23x8 20x11 | 23x10 23x9 23x8',
    'shoulder-press': '18x10 18x9 18x8 | 18x10 18x10 18x9 | 20x8 20x8 18x10 | 20x9 20x8 20x8 18x10',
    'pec-fly': '16x10 16x10 16x9 | 16x12 16x11 16x10 | 18x9 18x8 16x12 | 18x10 18x10 18x9',
    'cable-lateral-raise': '4x12 4x10 4x10 | 4x12 4x12 4x11 | 5x10 5x8 4x12 | 5x10 5x10 5x9',
    'front-raise': '4x10 4x10 4x8 | 4x12 4x10 4x10 | 5x8 5x8 4x12 | 5x10 5x9 5x8' } }
];
// Made-up notes, one per set.
const EXAMPLE_NOTES = {
  'hip-thrust': ['', '', '', 'last one was hard'],
  'bulgarian-split-squat': ['one DB', 'one DB', 'one DB'],
  'leg-press': ['wide stance, feet high'],
  'front-raise': ['on the cable']
};
const exampleNote = (ex, k) => (EXAMPLE_NOTES[ex] || [])[k] || '';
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
const show = (d, options) => esc(d.toLocaleDateString(undefined, options));

// Magazine-style headlines: the last word, or the end of a long single word, is in italics.
function headline(text) {
  const cut = text.trim().lastIndexOf(' ') + 1 || (text.length > 5 ? text.length - 3 : 0);
  return cut ? `${esc(text.slice(0, cut))}<i>${esc(text.slice(cut))}</i>` : esc(text);
}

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
    try {
      const saved = clean(JSON.parse(raw));
      // Examples saved before notes existed get theirs now.
      for (const w of saved.workouts) if (w.sample) for (const i of w.items) i.sets.forEach((s, k) => { s.n = s.n || exampleNote(i.ex, k); });
      return saved;
    }
    catch (e) { try { localStorage.setItem(KEY + '-damaged', raw); } catch (e2) { /* nothing more to do */ } }
  }
  return { v: 1, workouts: BLANK ? [] : samples(), custom: [], names: {}, units: {}, lastUnit: 'kg' };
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
  const out = { v: 1, custom: [], names: {}, workouts: [], units: {}, lastUnit: unit(d.lastUnit) };
  for (const c of d.custom) out.custom.push({ id: String(c.id), name: String(c.name), part: PARTS.includes(c.part) ? c.part : PARTS[0] });
  const known = new Set([...BANK, ...out.custom].map(e => e.id));
  for (const w of d.workouts) {
    if (!/^\d{4}-\d\d-\d\d$/.test(w.date) || !Array.isArray(w.items)) throw new Error('Not a workout backup');
    out.workouts.push({
      id: String(w.id), date: w.date, name: String(w.name || ''), created: num(w.created) || 0, sample: !!w.sample,
      start: num(w.start), end: num(w.end), last: num(w.last), running: !!w.running && num(w.start) !== null,
      items: w.items.filter(i => known.has(i.ex) && Array.isArray(i.sets)).map(i => ({ ex: i.ex, sets: i.sets.map(s => ({ w: num(s.w), r: num(s.r), u: unit(s.u), n: typeof s.n === 'string' ? s.n.slice(0, NOTE_LENGTH) : '' })) }))
    });
  }
  for (const [k, u] of Object.entries(d.units || {})) if (known.has(k)) out.units[k] = unit(u);
  for (const e of BANK) if (d.names && typeof d.names[e.id] === 'string' && d.names[e.id]) out.names[e.id] = d.names[e.id];
  return out;
}

function samples() {
  const now = new Date(), list = [];
  for (const plan of EXAMPLES) plan.minutes.forEach((length, week) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - plan.daysAgo - (plan.minutes.length - 1 - week) * 7, 17, 20 + week * 4);
    const start = day.getTime();
    list.push({ id: uid(), date: iso(day), name: plan.name, created: start, sample: true, start, end: start + length * 60000, last: null, running: false,
      items: Object.entries(plan.items).map(([ex, weeks]) => ({ ex,
        sets: weeks.split(' | ')[week].split(' ').map((set, k) => { const [w, r] = set.split('x').map(Number); return { w, r, u: 'kg', n: exampleNote(ex, k) }; }) })) });
  });
  return list;
}

/* ---------- looking things up ---------- */
const shortReps = ex => ex.reps === 'Seconds' ? 'Sec' : ex.reps || 'Reps';
// Built-in exercises keep their original name in the bank; a changed name is stored in db.names.
const exercises = () => [...BANK.map(e => db.names[e.id] ? { ...e, name: db.names[e.id] } : e), ...db.custom];
const exercise = id => exercises().find(e => e.id === id);
const workout = id => db.workouts.find(w => w.id === id);
const inOrder = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start || a.created) - (b.start || b.created);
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

/* ---------- workout times ---------- */
const minutes = w => w.start === null || !(w.running || w.end) ? 0 : Math.max(0, Math.round(((w.running ? Date.now() : w.end) - w.start) / 60000));
const running = () => db.workouts.find(w => w.running);
const stamp = t => { const d = new Date(t); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const moment = t => show(new Date(t), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function finish(w, at) {
  w.running = false;
  w.end = logged(w) && at > w.start ? at : null;
}
// Forgot to tap Finish? After 3 quiet hours the workout ends at its last logged set.
function closeForgotten() {
  const w = running();
  if (w && Date.now() - (w.last || w.start) > 3 * HOUR) { finish(w, w.last); save(); return true; }
}
function startWorkout() {
  const old = running(), now = Date.now();
  if (old) finish(old, old.last);
  const w = { id: uid(), date: iso(new Date(now)), name: '', created: now, sample: false, start: now, end: null, last: null, running: true, items: [] };
  db.workouts.push(w);
  save();
  go(`#/w/${w.id}`);
}
function emptyItem(id, w) {
  const u = unitOf(id);
  db.units[id] = u;
  return { ex: id, sets: Array.from({ length: lastTime(id, w).length || 3 }, () => ({ w: null, r: null, u, n: '' })) };
}

// Checks a new start or end. Returns the times to use, or a message saying what's wrong.
function newTimes(w, which, t) {
  let { start, end, running: on } = w;
  if (!isFinite(t)) return 'Choose a date and time';
  if (which === 'start') {
    if (t > Date.now()) return 'That start is in the future';
    const days = Math.round((toDate(iso(new Date(t))) - toDate(w.date)) / (24 * HOUR));
    if (days && end) { const e = new Date(end); e.setDate(e.getDate() + days); end = e.getTime(); }
    if (on && iso(new Date(t)) !== iso(new Date())) on = false;
    start = t;
  } else { end = t; on = false; }
  if (end && end <= start) return 'The end is before the start';
  if (end && end - start > 24 * HOUR) return 'That is longer than a day';
  return { start, end, running: on };
}

/* ---------- the graph ---------- */
// One graph per exercise: weight is the line on top, reps are the bars below, and colors match by weight.
function chart(ex, w) {
  const days = history(ex, w), unit = unitOf(ex), repsName = shortReps(exercise(ex));
  if (!days.length) return '';
  const colorOf = new Map(), sets = [], marks = [];
  const long = days.some(d => d.sets.some(o => o.w !== null && fmt(inUnit(o.w, o.u, unit)).length > 4));
  const STEP = long ? 42 : 35, GAP = 12;
  let x = 18;
  days.forEach((d, day) => {
    const from = x;
    d.sets.forEach((s, k) => {
      const load = inUnit(s.w, s.u, unit);
      if (load !== null && !colorOf.has(load)) colorOf.set(load, `var(--c${colorOf.size % COLORS})`);
      sets.push({ x, day, k: k + 1, w: load, r: s.r, c: load === null ? 'var(--c0)' : colorOf.get(load) });
      x += STEP;
    });
    marks.push({ x: Math.max((from + x - STEP) / 2, 34), // room for the date beside the axis
      text: show(toDate(d.date), { day: 'numeric', month: 'short' }), now: d.id === w.id });
    x += GAP;
  });
  const width = Math.max(x - GAP - STEP + 24, 64);

  // The weight part grows a little when an exercise has more than two different weights.
  const loads = [...colorOf.keys()].sort((a, b) => a - b), lo = loads[0], hi = loads[loads.length - 1];
  const TOP = 22, rise = loads.length < 2 ? 0 : Math.min(21 + (loads.length - 2) * 10, 51);
  const y = v => hi === lo ? TOP : TOP + (hi - v) / (hi - lo) * rise;
  const most = Math.max(...sets.map(s => s.r)), perRep = Math.min(4, 48 / most);
  const BASE = (loads.length ? TOP + rise + 27 : 20) + most * perRep, HEIGHT = BASE + 37;

  // Weights beside the axis: the lightest, the heaviest, and any between with room to read.
  const ticks = [];
  for (const v of [hi, lo, ...loads]) if (v !== undefined && ticks.every(t => Math.abs(y(t) - y(v)) >= 13)) ticks.push(v);

  let lines = '', points = '';
  sets.forEach((p, i) => {
    const q = sets[i - 1], top = BASE - p.r * perRep;
    if (p.w !== null) {
      if (q && q.day === p.day && q.w !== null) lines += `<line class="join" x1="${q.x}" y1="${y(q.w)}" x2="${p.x}" y2="${y(p.w)}" style="stroke:${q.c === p.c ? p.c : 'var(--join)'}"/>`;
      points += `<circle cx="${p.x}" cy="${y(p.w)}" r="2.6" style="fill:${p.c}"/><text class="value" x="${p.x}" y="${y(p.w) - 8}">${fmt(p.w)}</text>`;
    }
    points += `<rect x="${p.x - 2}" y="${top}" width="4" height="${BASE - top}" style="fill:${p.c}"/><text class="value" x="${p.x}" y="${top - 5}">${fmt(p.r)}</text><text x="${p.x}" y="${BASE + 15}">${p.k}</text>`;
  });
  const dates = marks.map(m => `<text${m.now ? ' class="now"' : ''} x="${m.x}" y="${BASE + 31}">${m.text}</text>`).join('');
  const label = marks.map((m, n) => `${m.text}: ${sets.filter(p => p.day === n).map(p => `${p.w === null ? '' : `${fmt(p.w)} ${unit}, `}${fmt(p.r)} ${repsName.toLowerCase()}`).join('; ')}`).join('. ');
  return `<div class="chart"><div class="axes"><h4 class="caps">${loads.length ? `Weight (${unit})` : repsName}</h4><svg width="36" height="${HEIGHT}" aria-hidden="true">
      ${ticks.map(t => `<text x="15" y="${y(t) + 4}">${fmt(t)}</text>`).join('')}${loads.length ? `<text x="15" y="${BASE - 12}">${repsName}</text>` : ''}
      <path class="axis" d="M35.5 8V${BASE}"/><text x="15" y="${BASE + 15}">Set</text></svg></div>
    <div class="plots" tabindex="0" aria-label="Progress graph"><svg width="${width}" height="${HEIGHT}" style="min-width:100%" role="img" aria-label="${label}"><path class="axis" d="M0 ${BASE}H2000"/>${lines}${points}${dates}</svg></div></div>`;
}

function drawChart(card, ex, w) {
  const box = card.querySelector('.chart-box');
  box.innerHTML = chart(ex, w);
  const c = box.querySelector('.plots');
  if (c) c.scrollLeft = c.scrollWidth;
}

/* ---------- log page ---------- */
const PLUS = '<svg class="plus" width="17" height="17" aria-hidden="true"><circle cx="8.5" cy="8.5" r="7.7"/><path d="M8.5 5.2V11.8M5.2 8.5H11.8"/></svg>';
const CALENDAR = '<svg width="20" height="19" viewBox="0 0 19 18" aria-hidden="true"><path d="M1 5.5H18M5.5 1V5.5M13.5 1V5.5"/>' + [[3.5, 10], [7.5, 10], [11.5, 10], [15.5, 10], [3.5, 14.5], [7.5, 14.5], [11.5, 14.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1"/>`).join('') + '</svg>';
const monthName = m => headline(m.toLocaleDateString(undefined, m.getFullYear() === new Date().getFullYear() ? { month: 'long' } : { month: 'long', year: 'numeric' }));
const TRASH = '<svg width="17" height="19" aria-hidden="true"><path d="M1 4H16M5.8 4V1.8Q5.8 1 6.6 1H10.4Q11.2 1 11.2 1.8V4M2.8 4L3.6 16.6Q3.7 18 5 18H12Q13.3 18 13.4 16.6L14.2 4M6.7 7.5L7 14.5M10.3 7.5L10 14.5"/></svg>';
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
    return `<span class="${on ? 'on' : ''}${iso(d) === today ? ' now' : ''}">${show(d, { weekday: 'narrow' })}<i></i></span>`;
  }).join('');
  let html = `<div class="top caps"><span>The log ${now.getFullYear()}</span><button class="link" data-go="#/backup">Backup</button></div>
    <div class="month-line"><h1>${headline(now.toLocaleDateString(undefined, { month: 'long' }))}</h1><button class="open-calendar" data-go="#/calendar" aria-label="Calendar">${CALENDAR}</button></div>
    <div class="counts"><span><b class="serif">${week}</b>this week</span><span><b class="serif">${month}</b>this month</span></div>
    <div class="week" aria-hidden="true">${strip}</div>
    ${running() ? `<button class="main" data-go="#/w/${esc(running().id)}">Continue workout</button>` : `<button class="main" data-do="start">${PLUS}Add workout</button>`}`;
  if (db.workouts.some(w => w.sample)) html += `<div class="sample"><span>These are example workouts</span><button class="link" data-do="clear-samples">Remove</button></div>`;
  if (!db.workouts.length) html += `<p class="empty">Your workouts will appear here.</p>`;
  for (const [k, list] of groups) {
    const n = list.filter(logged).length, m = toDate(k + '-01');
    if (k !== today.slice(0, 7)) html += `<div class="month"><h2>${monthName(m)}</h2><span class="soft">${n} workout${n === 1 ? '' : 's'}</span></div>`;
    html += '<div class="log">';
    for (const w of list) {
      const d = toDate(w.date);
      const lines = w.items.map(i => { const c = i.sets.filter(done).length; return `<small>${c ? c + 'x ' : ''}${esc(exercise(i.ex).name)}</small>`; }).join('');
      html += `<div class="swipe" data-workout="${esc(w.id)}"><button class="trash" data-do="delete-workout" aria-label="Delete">${TRASH}</button><button class="entry" data-go="#/w/${esc(w.id)}"><span class="date"><b class="serif">${d.getDate()}</b><span class="caps soft">${show(d, { weekday: 'short' })}</span></span><span><span class="entry-head"><span class="name serif">${headline(w.name || 'Workout')}</span><span class="soft time">${w.running ? 'Now' : minutes(w) ? minutes(w) + ' min' : ''}</span></span>${lines}</span></button></div>`;
    }
    html += '</div>';
  }
  app.innerHTML = html + '<dialog class="menu"></dialog>';
}

/* ---------- calendar ---------- */
// This month and every month with a workout, newest first. Weeks start on Monday, like the week on the log.
function calendarPage() {
  const today = iso(new Date()), days = new Map();
  for (const w of db.workouts.filter(logged).sort(inOrder)) days.set(w.date, [...(days.get(w.date) || []), w]);
  const months = [...new Set([today, ...days.keys()].map(d => d.slice(0, 7)))].sort().reverse();
  const letters = [1, 2, 3, 4, 5, 6, 7].map(n => `<span>${show(new Date(2024, 0, n), { weekday: 'narrow' })}</span>`).join(''); // January 1, 2024 was a Monday
  app.innerHTML = `<div class="pinned"><div class="top caps"><button class="link" data-go="#/">Log</button><span class="soft">Calendar</span></div><div class="calendar letters" aria-hidden="true">${letters}</div></div>` + months.map(k => {
    const first = toDate(k + '-01'), count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    let cells = '';
    for (let n = 1; n <= count; n++) {
      const date = `${k}-${pad(n)}`, list = days.get(date) || [], number = `<i>${n}</i>`;
      const names = list.map((w, at) => `<button data-go="#/w/${esc(w.id)}" aria-label="${show(toDate(date), { month: 'long', day: 'numeric' })}: ${esc(w.name || 'Workout')}">${at ? '' : number}<small>${esc(w.name || 'Workout')}</small></button>`).join('');
      cells += `<div class="day${list.length ? ' on' : ''}${date === today ? ' now' : ''}${date > today ? ' later' : ''}"${n === 1 ? ` style="grid-column-start:${(first.getDay() + 6) % 7 + 1}"` : ''}>${names || number}</div>`;
    }
    return `<h2 class="calendar-month">${monthName(first)}</h2><div class="calendar">${cells}</div>`;
  }).join('');
}

// Swiping a workout left shows the trash can. Swiping never deletes anything by itself.
const TRASH_WIDTH = 64;
let swipe = null, swiped = false;
const openSwipe = () => app.querySelector('.swipe.open');
function closeSwipe() { const row = openSwipe(); if (row) row.classList.remove('open'); }
app.addEventListener('pointerdown', e => {
  swiped = false;
  const entry = e.target.closest('.entry');
  if (!entry || swipe || e.button) return;
  const row = entry.parentElement;
  swipe = { entry, row, pointer: e.pointerId, x: e.clientX, y: e.clientY, from: row.classList.contains('open') ? -TRASH_WIDTH : 0, at: 0, on: false };
});
addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.pointer) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (!swipe.on) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
    if (Math.abs(dx) <= Math.abs(dy)) { swipe = null; return; } // scrolling up or down
    swipe.on = swiped = true;
    if (openSwipe() !== swipe.row) closeSwipe();
    swipe.entry.setPointerCapture(e.pointerId);
    swipe.row.classList.add('moving');
  }
  swipe.at = Math.max(-TRASH_WIDTH - 12, Math.min(0, swipe.from + dx));
  swipe.entry.style.transform = `translateX(${swipe.at}px)`;
});
function endSwipe(e) {
  if (!swipe || e.pointerId !== swipe.pointer) return;
  const { entry, row, from, at, on } = swipe;
  swipe = null;
  if (!on) return;
  row.classList.remove('moving');
  row.classList.toggle('open', e.type === 'pointercancel' ? from < 0 : from < 0 ? at < from + 20 : at < -20);
  entry.style.transform = '';
}
addEventListener('pointerup', endSwipe);
addEventListener('pointercancel', endSwipe);
// The tap that ends a swipe, or that puts an open workout back, shouldn't also open something.
app.addEventListener('click', e => {
  const open = openSwipe();
  if (!swiped && (!open || e.target.closest('.trash, .menu'))) return;
  if (!swiped) closeSwipe();
  swiped = false;
  e.stopPropagation();
  e.preventDefault();
}, true);

let askedAt = 0;
function askDelete(w) {
  const menu = app.querySelector('.menu');
  menu.dataset.workout = w.id;
  menu.setAttribute('aria-label', 'Delete workout');
  menu.innerHTML = `<div class="ask"><h3>Are you sure you want to delete this workout?</h3>
    <p class="soft">${esc(w.name.trim() || 'Workout')}, ${show(toDate(w.date), { weekday: 'short', day: 'numeric', month: 'short' })}.${logged(w) ? ' Its sets will also leave your graphs.' : ''}</p>
    <div class="two"><button class="caps yes" data-do="confirm-delete">Delete</button><button class="caps" data-do="keep-workout" autofocus>Keep it</button></div></div>`;
  const row = openSwipe();
  menu.onclose = () => { if (row) row.classList.remove('open'); };
  menu.showModal();
  askedAt = performance.now();
}

/* ---------- workout page ---------- */
const titleButton = w => `<button data-do="rename" aria-label="Workout name: ${esc(w.name || 'none')}. Tap to change.">${w.name.trim() ? headline(w.name.trim()) : '<span class="soft">Name this workout</span>'}</button>`;
function timeRow(w, which) {
  const t = w[which], text = which === 'end' && w.running ? 'Now' : t ? moment(t) : which === 'start' ? show(toDate(w.date), { weekday: 'short', day: 'numeric', month: 'short' }) : 'Add';
  return { text, value: stamp(t || (which === 'start' ? toDate(w.date).getTime() + 12 * HOUR : w.running ? Date.now() : (w.start || toDate(w.date).getTime() + 12 * HOUR) + HOUR)) };
}
function drawTimes(w) {
  for (const which of ['start', 'end']) {
    const input = app.querySelector(`[data-time="${which}"]`), row = timeRow(w, which);
    input.previousElementSibling.innerHTML = row.text;
    if (input !== document.activeElement) input.value = row.value;
  }
  drawClock(w);
}
function drawClock(w) {
  app.querySelector('.clock').textContent = w.running || minutes(w) ? `${minutes(w)} min` : '';
}
// The top row stays on screen, so the log is always one tap away.
const topRow = w => w.running
  ? '<button class="link" data-go="#/">Log</button><span class="clock caps soft"></span><button class="link finish" data-do="finish"><span>Finish</span></button>'
  : '<button class="check" data-go="#/" aria-label="Back to log"><span><svg width="13" height="11" aria-hidden="true"><path d="M1 6L4.7 9.7L12 1.3"/></svg></span></button><span class="clock caps soft"></span><span class="check"></span>';
function workoutPage(w) {
  const row = (which, name) => `<label class="when"><span>${name}</span><span class="soft"></span><input type="datetime-local" data-time="${which}" aria-label="${name} date and time"></label>`;
  app.innerHTML = `<div class="top pinned">${topRow(w)}</div>
    <h1 class="title">${titleButton(w)}</h1>
    <div class="times">${row('start', 'Start')}${row('end', 'End')}</div>
    ${w.items.map((i, n) => `<section class="item" data-item="${n}"></section>`).join('')}
    <button class="main" data-go="#/add/${esc(w.id)}">${PLUS}Add exercise</button>
    <button class="link delete" data-do="delete-workout">Delete workout</button>
    <dialog class="menu"></dialog>`;
  drawTimes(w);
  w.items.forEach((i, n) => drawItem(w, n));
}

function drawItem(w, n) {
  const item = w.items[n], ex = exercise(item.ex), unit = unitOf(item.ex), last = lastTime(item.ex, w);
  const card = app.querySelector(`[data-item="${n}"]`), repsName = ex.reps || 'Reps';
  card.innerHTML = `<div class="item-head">${iconSvg(ex)}<h3>${esc(ex.name)}</h3><button class="x dots" data-do="menu" aria-label="Options for ${esc(ex.name)}"><svg width="15" height="3" aria-hidden="true"><circle cx="1.5" cy="1.5" r="1.2"/><circle cx="7.5" cy="1.5" r="1.2"/><circle cx="13.5" cy="1.5" r="1.2"/></svg></button></div>
    <div class="row names caps"><span class="n">Set</span><span><button class="unit caps" data-do="unit" aria-label="Weight in ${unit}. Tap to change.">${unit}</button></span><span>${shortReps(ex)}</span><span class="memo-name">Notes</span><span></span></div>
    ${item.sets.map((s, k) => {
      const p = last[k], hintW = p && p.w !== null ? fmt(inUnit(p.w, p.u, unit)) : '–', hintR = p ? fmt(p.r) : '–', hintN = p ? p.n : '';
      return `<div class="row" data-set="${k}"><span class="n serif">${k + 1}</span>
        <input data-num="w" inputmode="decimal" autocomplete="off" aria-label="Set ${k + 1} weight" placeholder="${hintW}" value="${s.w === null ? '' : fmt(s.w)}">
        <input data-num="r" inputmode="numeric" autocomplete="off" aria-label="Set ${k + 1} ${repsName.toLowerCase()}" placeholder="${hintR}" value="${s.r === null ? '' : fmt(s.r)}">
        <span class="memo" data-text="${esc(s.n || hintN)}"><textarea data-note rows="1" maxlength="${NOTE_LENGTH}" autocomplete="off" enterkeyhint="done" aria-label="Set ${k + 1} notes" placeholder="${esc(hintN)}">${esc(s.n)}</textarea></span>
        <button class="x" data-do="delete-set" aria-label="Remove set ${k + 1}">×</button></div>`;
    }).join('')}
    <button class="link add" data-do="add-set">${PLUS}Add set</button><div class="chart-box"></div>`;
  drawChart(card, item.ex, w);
}

// The small menu behind the three dots.
function openMenu(w, n) {
  const menu = app.querySelector('.menu'), name = esc(exercise(w.items[n].ex).name);
  menu.dataset.item = n;
  menu.setAttribute('aria-label', `Options for ${exercise(w.items[n].ex).name}`);
  menu.innerHTML = `<div class="menu-head"><span class="serif">${name}</span><button class="x" data-do="close-menu" aria-label="Close">×</button></div>
    <button data-do="edit-item">Edit${PEN}</button>
    ${w.items.length > 1 ? `<button data-go="#/order/${esc(w.id)}">Move${GRIP}</button>` : ''}
    <button class="bad" data-do="delete-item">Delete${MINUS}</button>`;
  menu.showModal();
}

// Changing a name. Workouts point to the exercise itself, so its sets and graph stay with it.
const named = name => exercises().find(e => e.name.toLowerCase() === name.toLowerCase());
function editForm(w, n) {
  const menu = app.querySelector('.menu');
  menu.innerHTML = `<form class="edit"><div class="top"><button type="button" class="link" data-do="close-menu">Cancel</button><button class="link">Save</button></div>
    <input class="serif" name="name" aria-label="Exercise name" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(exercise(w.items[n].ex).name)}">
    <p class="soft" role="status">Changes the name in every workout. Your sets and graph stay the same.</p></form>`;
  const box = menu.querySelector('input');
  box.focus();
  box.setSelectionRange(box.value.length, box.value.length);
}
function renameExercise(w, n, form) {
  const id = w.items[n].ex, name = form.name.value.replace(/\s+/g, ' ').trim(), same = name && named(name);
  if (!name || (same && same.id !== id)) {
    form.name.setAttribute('aria-invalid', 'true');
    form.querySelector('p').textContent = name ? 'Another exercise already has that name.' : 'Type a name.';
    return form.name.focus();
  }
  form.closest('dialog').close();
  if (name === exercise(id).name) return;
  undoable('Name changed', () => {
    const own = db.custom.find(e => e.id === id);
    if (own) own.name = name;
    else if (name === BANK.find(e => e.id === id).name) delete db.names[id];
    else db.names[id] = name;
  });
  drawItem(w, n);
}
// Keeps the menu above the phone's keyboard.
function liftMenu() {
  const menu = app.querySelector('.menu[open]'), v = window.visualViewport;
  if (menu) menu.style.marginBottom = `${Math.max(0, innerHeight - v.height - v.offsetTop)}px`;
}
if (window.visualViewport) for (const type of ['resize', 'scroll']) visualViewport.addEventListener(type, liftMenu);

/* ---------- exercise order page ---------- */
const PEN = '<svg width="13" height="13" aria-hidden="true"><path fill="none" d="M1.5 11.5l.6-2.6L9.4 1.6l2 2-7.3 7.3z"/></svg>';
const GRIP = '<svg width="11" height="7" aria-hidden="true"><path d="M0 .5H11M0 3.5H11M0 6.5H11"/></svg>';
const MINUS = '<svg class="minus" width="15" height="15" aria-hidden="true"><circle cx="7.5" cy="7.5" r="6.9"/><path d="M4.5 7.5H10.5"/></svg>';
// Works on a list of positions, so the workout itself only changes when Done is tapped.
let order = null;
function orderPage(w) {
  order = { items: [...w.items], keys: w.items.map((i, k) => k) };
  app.innerHTML = `<div class="top pinned"><button class="link" data-go="#/w/${esc(w.id)}">Cancel</button><button class="link" data-do="save-order">Done</button></div>
    <h1 class="order-title">Exercise <i>order</i></h1><ul class="order"></ul>`;
  drawOrder();
}
function drawOrder() {
  app.querySelector('.order').innerHTML = order.keys.map(k => {
    const name = esc(exercise(order.items[k].ex).name);
    return `<li data-key="${k}"><button data-do="order-remove" aria-label="Remove ${name}">${MINUS}</button><span class="serif">${name}</span><button class="grip" aria-label="Move ${name}. Drag, or use the up and down arrow keys.">${GRIP}</button></li>`;
  }).join('');
}
function removeFromOrder(key) {
  if (held) return;
  const mine = order, at = order.keys.indexOf(key);
  order.keys.splice(at, 1);
  drawOrder();
  toast(`${exercise(order.items[key].ex).name} removed`, () => {
    if (order !== mine) return;
    order.keys.splice(Math.min(at, order.keys.length), 0, key);
    drawOrder();
  });
}
function saveOrder(w) {
  if (held) return;
  const { items, keys } = order, page = `#/w/${w.id}`;
  toastBox.hidden = true;
  if (keys.length !== items.length || keys.some((k, n) => k !== n))
    undoable(keys.length < items.length ? 'Exercises updated' : 'Order saved', () => { w.items = keys.map(k => items[k]); w.sample = false; }, page);
  go(page);
}

// Dragging: the row lifts and follows the finger, and the others slide aside to show where it will land.
let held = null;
const readOrder = () => { order.keys = [...app.querySelectorAll('.order li')].map(li => Number(li.dataset.key)); };
function shift(li, up) {
  const other = up ? li.previousElementSibling : li.nextElementSibling;
  if (other) li.parentElement.insertBefore(other, up ? li.nextElementSibling : li);
  return !!other;
}
app.addEventListener('pointerdown', e => {
  const grip = e.target.closest('.grip');
  if (!grip || held || e.button) return;
  const li = grip.parentElement, rows = [...li.parentElement.children], from = rows.indexOf(li);
  held = { li, rows, from, to: from, pointer: e.pointerId, y: e.clientY, startY: e.clientY + scrollY,
    spots: rows.map(el => ({ top: el.offsetTop, height: el.offsetHeight })) };
  rows.forEach(el => el.classList.toggle('slides', el !== li));
  li.classList.add('held');
  follow();
  requestAnimationFrame(edgeScroll);
});
function follow() {
  const { li, rows, from, spots } = held, me = spots[from], last = spots[spots.length - 1];
  const up = spots[0].top - me.top, down = last.top + last.height - me.top - me.height;
  const d = Math.max(up - 6, Math.min(down + 6, held.y + scrollY - held.startY));
  held.to = from;
  spots.forEach((spot, i) => {
    const middle = spot.top + spot.height / 2;
    if (i < from && me.top + d < middle) held.to = Math.min(held.to, i);
    if (i > from && me.top + me.height + d > middle) held.to = i;
  });
  li.style.transform = `translateY(${d}px) scale(1.015)`;
  rows.forEach((el, i) => {
    if (el === li) return;
    const move = i > from && i <= held.to ? -me.height : i < from && i >= held.to ? me.height : 0;
    el.style.transform = move ? `translateY(${move}px)` : '';
  });
}
// Long lists scroll while a row is held near the top or bottom of the screen.
function edgeScroll() {
  if (!held) return;
  const by = held.y < app.querySelector('.pinned').getBoundingClientRect().bottom + 16 ? -6 : held.y > innerHeight - 60 ? 6 : 0, was = scrollY;
  if (by) scrollBy(0, by);
  if (scrollY !== was) follow();
  requestAnimationFrame(edgeScroll);
}
addEventListener('pointermove', e => {
  if (!held || e.pointerId !== held.pointer) return;
  held.y = e.clientY;
  follow();
});
function letGo(e) {
  if (!held || e.pointerId !== held.pointer) return;
  const { li, rows, from, to } = held, was = li.getBoundingClientRect().top;
  held = null;
  rows.forEach(el => { el.classList.remove('slides', 'held'); el.style.transform = ''; });
  if (!li.isConnected || !order) return;
  if (to !== from) {
    li.parentElement.insertBefore(li, to > from ? rows[to].nextElementSibling : rows[to]);
    readOrder();
  }
  // Settle into place.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    li.animate([{ transform: `translateY(${was - li.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: 140, easing: 'ease-out' });
}
addEventListener('pointerup', letGo);
addEventListener('pointercancel', letGo);
app.addEventListener('keydown', e => {
  const grip = e.target.closest('.grip');
  if (!grip || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  if (shift(grip.parentElement, e.key === 'ArrowUp')) readOrder();
});

/* ---------- exercise bank ---------- */
let filter = { text: '', part: '' };
function bankPage(w) {
  filter = { text: '', part: '' };
  app.innerHTML = `<div class="top pinned"><button class="link" data-go="#/w/${esc(w.id)}">Cancel</button><button class="link" data-do="new-exercise">${PLUS}New exercise</button></div>
    <input class="search" type="search" placeholder="Search exercises" aria-label="Search exercises" autocomplete="off">
    <div class="parts">${['', ...PARTS].map(p => `<button class="caps" data-part="${p}" aria-pressed="${!p}">${p || 'All'}</button>`).join('')}</div>
    <div id="new"></div><div id="bank"></div>`;
  drawBank();
}
function drawBank() {
  const words = filter.text.toLowerCase().split(/\s+/).filter(Boolean);
  const all = exercises().filter(e => (!filter.part || e.part === filter.part) && words.every(t => e.name.toLowerCase().includes(t)));
  document.getElementById('bank').innerHTML = PARTS.map(p => {
    const list = all.filter(e => e.part === p).sort((a, b) => a.name.localeCompare(b.name));
    return list.length ? `<h2>${p}</h2><div class="bank">${list.map(e => `<button data-pick="${esc(e.id)}">${iconSvg(e)}<span class="serif">${esc(e.name)}</span></button>`).join('')}</div>` : '';
  }).join('') || `<p class="empty">Not in the bank yet.<br><button class="link" data-do="new-exercise">${PLUS}New exercise</button></p>`;
}
function newExerciseForm() {
  document.getElementById('new').innerHTML = `<form><label>Name<input name="name" maxlength="60" required autocomplete="off" value="${esc(filter.text)}"></label>
    <label>Body part<select name="part">${PARTS.map(p => `<option${p === filter.part ? ' selected' : ''}>${p}</option>`).join('')}</select></label>
    <button class="main">${PLUS}Add</button></form>`;
  document.querySelector('#new input').focus();
}
function pick(w, id) {
  let n = w.items.findIndex(i => i.ex === id);
  if (n < 0) {
    n = w.items.push(emptyItem(id, w)) - 1;
    save(w);
  }
  showItem = n;
  go(`#/w/${w.id}`);
}

/* ---------- backup page ---------- */
function backupPage() {
  app.innerHTML = `<div class="top"><button class="link" data-go="#/">Back to log</button></div><h1>Back<i>up</i></h1>
    <div class="note"><p>Your workouts are only on this device. Save a copy now and then.</p><button class="main" data-do="backup">Save a copy</button></div>
    <div class="note"><p>Open a saved copy. It replaces what is here now.</p><button class="link" data-do="restore">Choose file</button><input type="file" id="file" accept=".json,application/json" hidden></div>`;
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
function undoable(text, change, page = location.hash) {
  const before = JSON.stringify(db);
  change();
  if (save()) toast(text, () => { db = clean(JSON.parse(before)); save(); go(page); });
}

/* ---------- moving between pages ---------- */
let showItem = null, shown = null;
function go(hash) { if (location.hash === hash || (!location.hash && hash === '#/')) render(); else location.hash = hash; }
function render() {
  const here = location.hash || '#/', place = here === shown ? scrollY : 0;
  shown = here;
  const [, page, id] = location.hash.split('/');
  // Opening a workout and leaving it empty shouldn't add it to the log.
  closeForgotten();
  const kept = db.workouts.filter(w => w.id === id || w.items.length || w.name);
  if (kept.length !== db.workouts.length) { db.workouts = kept; save(); }
  const w = id && workout(id);
  order = held = swipe = null;
  if (page === 'w' && w) workoutPage(w);
  else if (page === 'add' && w) bankPage(w);
  else if (page === 'order' && w) orderPage(w);
  else if (page === 'calendar') calendarPage();
  else if (page === 'backup') backupPage();
  else logPage();
  scrollTo(0, place); // redrawing the same page, such as after Undo, keeps your place
  if (page === 'w' && showItem !== null) { const c = app.querySelector(`[data-item="${showItem}"]`); if (c) c.scrollIntoView(); }
  showItem = null;
}
const current = () => workout(location.hash.split('/')[2]);

/* ---------- taps and typing ---------- */
app.addEventListener('click', e => {
  if (e.target.closest('.menu') && performance.now() - askedAt < 350) return; // an accidental double tap
  if (e.target.matches('.menu')) return e.clientY < e.target.getBoundingClientRect().top ? e.target.close() : undefined; // a tap outside the menu
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.go) { if (order) toastBox.hidden = true; return go(b.dataset.go); }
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
    case 'start': return startWorkout();
    case 'finish':
      if (logged(w)) undoable('Workout finished', () => finish(w, Date.now()));
      else { finish(w, 0); save(); }
      return go('#/');
    case 'rename': {
      const h = b.parentElement;
      h.innerHTML = `<input data-field="name" aria-label="Workout name" maxlength="60" autocomplete="off" enterkeyhint="done" value="${esc(w.name)}">`;
      return h.firstElementChild.focus();
    }
    case 'clear-samples': undoable('Examples removed', () => { db.workouts = db.workouts.filter(x => !x.sample); }); return render();
    case 'delete-workout': return askDelete(w || workout(b.parentElement.dataset.workout));
    case 'keep-workout': closeSwipe(); return b.closest('dialog').close();
    case 'confirm-delete': {
      const menu = b.closest('dialog'), id = menu.dataset.workout;
      menu.close();
      undoable('Workout deleted', () => { db.workouts = db.workouts.filter(x => x.id !== id); });
      return go('#/');
    }
    case 'menu': return openMenu(w, n);
    case 'edit-item': return editForm(w, n);
    case 'close-menu': return card.close();
    case 'order-remove': return removeFromOrder(Number(b.parentElement.dataset.key));
    case 'save-order': return saveOrder(w);
    case 'delete-item': undoable('Exercise removed', () => { w.items.splice(n, 1); }); return workoutPage(w);
    case 'delete-set': undoable('Set removed', () => { item.sets.splice(k, 1); }); return drawItem(w, n);
    case 'add-set': {
      item.sets.push({ w: null, r: null, u: unitOf(item.ex), n: '' }); save(w); drawItem(w, n);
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
  if (t.dataset.note !== undefined) {
    const s = w.items[t.closest('[data-item]').dataset.item].sets[t.closest('[data-set]').dataset.set];
    s.n = t.value.replace(/\s+/g, ' ').trim();
    t.parentElement.dataset.text = t.value || t.placeholder; // the box grows to fit this
    save(w);
  }
  if (t.dataset.num) {
    const s = w.items[t.closest('[data-item]').dataset.item].sets[t.closest('[data-set]').dataset.set];
    const v = readNumber(t.value, t.dataset.num === 'r');
    s[t.dataset.num] = Number.isNaN(v) ? null : v;
    if (w.running && done(s)) w.last = Date.now();
    if (!Number.isNaN(v)) t.removeAttribute('aria-invalid');
    save(w);
  }
});

app.addEventListener('change', e => {
  const t = e.target, w = current();
  if (t.id === 'file' && t.files[0]) return restore(t.files[0]);
  if (t.dataset.time) {
    const next = newTimes(w, t.dataset.time, new Date(t.value).getTime()), wrong = typeof next === 'string';
    t.setAttribute('aria-invalid', wrong);
    if (!wrong) applyTimes(w, next);
  }
  if (t.dataset.num) {
    const card = t.closest('[data-item]'), row = t.closest('[data-set]'), item = w.items[card.dataset.item], s = item.sets[row.dataset.set];
    if (Number.isNaN(readNumber(t.value, t.dataset.num === 'r'))) t.setAttribute('aria-invalid', 'true');
    // Reps typed but weight left alone: use the dim weight from last time.
    const wBox = row.querySelector('[data-num="w"]');
    const lastWeight = readNumber(wBox.placeholder);
    if (t.dataset.num === 'r' && done(s) && !wBox.value && lastWeight >= 0 && lastWeight !== null) {
      s.w = lastWeight; wBox.value = wBox.placeholder; save();
    }
    drawChart(card, item.ex, w);
  }
});

function applyTimes(w, next) {
  const day = w.date, on = w.running;
  Object.assign(w, next);
  w.date = iso(new Date(w.start || toDate(w.date)));
  save(w);
  drawTimes(w);
  if (day !== w.date) w.items.forEach((i, n) => drawItem(w, n));
  if (on && !w.running) { app.querySelector('.pinned').innerHTML = topRow(w); drawClock(w); }
}

app.addEventListener('focusout', e => {
  const w = current(), t = e.target;
  if (t.dataset.time && w && t.isConnected) {
    if (t.getAttribute('aria-invalid') === 'true') toast(newTimes(w, t.dataset.time, new Date(t.value).getTime()));
    t.removeAttribute('aria-invalid');
    setTimeout(() => { if (t.isConnected) drawTimes(w); });
  }
  if (e.target.dataset.field === 'name' && w && e.target.isConnected) {
    const h = e.target.parentElement;
    setTimeout(() => { if (h.isConnected) h.innerHTML = titleButton(w); });
  }
});
app.addEventListener('keydown', e => { 
  if (e.key !== 'Enter' || (e.target.dataset.field !== 'name' && e.target.dataset.note === undefined)) return;
  e.preventDefault();
  e.target.blur();
});
app.addEventListener('click', e => {
  const t = e.target, w = current();
  if (!t.dataset.time) return;
  // Adding an end to an older workout: begin at one hour, then adjust.
  if (t.dataset.time === 'end' && !w.end && !w.running && w.start) applyTimes(w, { start: w.start, end: w.start + HOUR, running: false });
  if (t.showPicker) try { t.showPicker(); } catch (err) { /* the phone opens its own */ }
});

// Keep the clock moving, also after the phone has been asleep.
function tick() {
  const w = current();
  if (closeForgotten()) return w && location.hash.startsWith('#/w/') ? render() : undefined;
  if (w && w.running && app.querySelector('.clock')) drawClock(w);
}
setInterval(tick, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

app.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.matches('.edit')) return renameExercise(current(), Number(e.target.closest('.menu').dataset.item), e.target);
  const name = e.target.name.value.trim(), part = e.target.part.value;
  if (!name) return;
  let ex = named(name);
  if (!ex) { ex = { id: 'my-' + uid(), name, part }; db.custom.push(ex); save(); }
  pick(current(), ex.id);
});

// Stops iPhones zooming in when a small text box is tapped. Pinching to zoom still works there.
if (/iPhone|iPad|iPod/.test(navigator.userAgent)) document.querySelector('meta[name=viewport]').content += ', maximum-scale=1';

addEventListener('hashchange', render);
save();
render();
