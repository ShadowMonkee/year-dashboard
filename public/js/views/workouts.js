// Workouts: plans, a page for the running workout, and progress per exercise.
import { PEOPLE } from '../who.js';
import { api, esc, today, addDays, weekStart, monthStart, daysInMonth, MONTHS, DOW, parse, chip, empty, fmtRelative, fmtDate, daysBetween, toast } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, celebrate, xpFloat, fx } from '../shared.js';
import { climbScene } from '../dusk.js';
import { tipAttr } from '../chart-tip.js';
import { XP } from '../model.js';
import { workoutForm, renameExerciseForm } from '../forms.js';
import { activeActions, people } from '../active.js';
import { exercisesOf, exerciseTarget, parseExercise, nameKey, setText, beats } from '../rules.js';

const STARTERS = [
  { title: 'Full body at home', days: [1, 4], exercises: ['Squats 3x12', 'Push-ups 3x8', 'Glute bridge 3x12', 'Plank 3x30 s'] },
  { title: 'Gym basics', days: [2, 5], exercises: ['Squat 3x8', 'Bench press 3x8', 'Row 3x10', 'Shoulder press 3x8'] },
  { title: 'Easy run', days: [6], exercises: ['Run 3 km'] },
];
const current = (ctx) => ctx.d.workout(location.hash.split('/')[2]);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const each = (f) => (f === 'all' ? PEOPLE : [f]);

function hero(ctx) {
  const f = people(ctx.filter);
  const from = monthStart(today());
  const month = MONTHS[parse(from).getMonth()];
  const done = ctx.d.workouts(f).filter((w) => w.date.slice(0, 7) === from.slice(0, 7)).length;
  let planned = 0;
  for (let i = 0; i < daysInMonth(from); i++) for (const p of ctx.d.plansOn(addDays(from, i), ctx.filter)) planned += p.owner === 'us' && f === 'all' ? PEOPLE.length : 1;
  const goal = planned || 8;
  const text = done >= goal ? `${plural(done, 'workout')} in ${month}. You are at the top.` : planned ? `${done} of ${goal} planned workouts in ${month}. Each one climbs a bit higher.` : `${plural(done, 'workout')} in ${month}. The top is at ${goal}.`;
  return `<section class="dusk">${climbScene(done, goal)}<div class="dusk-text"><h1>Workouts</h1><p>${text}</p><div class="dusk-actions"><button class="btn glassy" data-action="logWorkout">${icon('plus', 15)} Log a workout</button></div></div></section>`;
}

function plansCard(ctx) {
  const plans = ctx.d.plans(ctx.filter);
  const left = STARTERS.map((s, i) => [s, i]).filter(([s]) => !ctx.data.workout_plans.some((p) => p.title === s.title));
  return `<section class="card c8"><header class="card-head"><div><h2>Plans</h2><p class="sub">${plans.length ? 'Start one, and the weights of last time are filled in' : 'Take a ready plan, or write your own'}</p></div><button class="icon-btn round" data-action="addPlan" aria-label="New plan">${icon('plus', 16)}</button></header>
    ${plans.map((p) => `<article class="wk-plan"><button class="wk-plan-main" data-action="editPlan" data-id="${p.id}"><b>${esc(p.title)}</b><small>${p.days?.length ? p.days.map((x) => DOW[x - 1]).join(', ') : 'Any day'}</small>
      <span>${exercisesOf(p).map((x) => `<em>${esc(x.title)} <i>${esc(exerciseTarget(x))}</i></em>`).join('')}</span></button>
      <div class="row-gap">${chip(p.owner, ctx.names)}<button class="btn small" data-action="startPlan" data-id="${p.id}">${icon('play', 13)} Start</button></div></article>`).join('')}
    ${left.length ? `<div class="gr-chips ${plans.length ? 'mt-s' : ''}">${left.map(([s, i]) => `<button class="chip-btn" data-action="addStarterPlan" data-i="${i}">+ ${s.title}</button>`).join('')}</div>` : ''}</section>`;
}

function weekCard(ctx) {
  const ws = weekStart(today());
  const who = each(people(ctx.filter));
  return `<section class="card c4"><header class="card-head"><div><h2>This week</h2><p class="sub">Outlined days are planned</p></div></header>
    <div class="wk-week"><span></span>${DOW.map((x, i) => `<small class="${addDays(ws, i) === today() ? 'is-today' : ''}">${x[0]}</small>`).join('')}
    ${who.map((o) => `<b>${esc(ctx.names[o])}</b>${DOW.map((label, i) => {
      const date = addDays(ws, i);
      const done = ctx.d.workouts(o).some((w) => w.date === date);
      const plan = ctx.d.plansOn(date, o).length > 0;
      return `<i class="own-${o} ${done ? 'on' : plan ? 'plan' : ''}" role="img" aria-label="${label}: ${done ? 'trained' : plan ? 'planned' : 'rest'}" title="${label}: ${done ? 'trained' : plan ? 'planned' : 'rest'}"></i>`;
    }).join('')}`).join('')}</div>
    ${who.map((o) => { const n = ctx.d.workouts(o).filter((w) => w.date >= addDays(today(), -29)).length; return `<p class="wk-sum">${esc(ctx.names[o])}: <b>${plural(n, 'workout')}</b> in 30 days</p>`; }).join('')}</section>`;
}

// Best set of each workout, as one line per person.
function progressCard(ctx) {
  const f = people(ctx.filter);
  const names = ctx.d.exerciseNames(f);
  if (!names.length) return '';
  const name = names.find((n) => nameKey(n) === nameKey(ctx.state.exercise)) || names[0];
  const all = each(f).map((o) => ({ o, sets: ctx.d.history(o, name) })).filter((x) => x.sets.length);
  const kind = all[0].sets.at(-1).kind;
  const weighted = all.some((x) => x.sets.some((s) => s.kg > 0)) && kind === 'reps';
  const value = (s) => (kind === 'cardio' ? s.km : kind === 'time' ? s.secs : weighted ? s.kg : s.reps) || 0;
  const unit = kind === 'cardio' ? 'km' : kind === 'time' ? 'seconds' : weighted ? 'kg' : 'reps';
  const lines = all.map(({ o, sets }) => {
    const byWorkout = new Map();
    for (const s of sets) { const b = byWorkout.get(s.workout_id); if (!b || beats(s, b)) byWorkout.set(s.workout_id, s); }
    return { o, best: ctx.d.best(sets), points: [...byWorkout.values()].slice(-24).map((s) => ({ date: s.date, v: value(s), text: setText(s) })) };
  });
  const pts = lines.flatMap((l) => l.points);
  const from = pts.reduce((a, p) => (p.date < a ? p.date : a), pts[0].date);
  const span = Math.max(1, daysBetween(from, pts.reduce((a, p) => (p.date > a ? p.date : a), from)));
  const top = Math.max(...pts.map((p) => p.v), 1);
  const low = Math.min(...pts.map((p) => p.v));
  const pad = Math.max((top - low) * 0.2, top * 0.05);
  const lo = Math.max(0, low - pad), hi = top + pad;
  const x = (p) => (span === 1 && pts.every((q) => q.date === from) ? 50 : 3 + (daysBetween(from, p.date) / span) * 94);
  const y = (v) => 100 - ((v - lo) / (hi - lo)) * 100;
  const marks = low === top ? [top] : [top, low];
  return `<section class="card c8"><header class="card-head"><div><h2>Progress</h2><p class="sub">Best set of each workout, in ${unit}</p></div><div class="row-gap"><select class="wk-pick" data-change="pickExercise" aria-label="Exercise">${names.map((n) => `<option ${n === name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select><button class="icon-btn round" data-action="renameExercise" data-name="${esc(name)}" aria-label="Rename ${esc(name)}">${icon('pen', 15)}</button></div></header>
    <div class="wk-chart">${marks.map((v) => `<span class="wk-axis" style="top:${y(v).toFixed(1)}%"><small>${+v.toFixed(1)}</small></span>`).join('')}
      <div class="wk-plot" data-chart="line" tabindex="0" aria-label="${esc(name)}: use the left and right arrow keys to read each value"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.map((l) => `<polyline class="own-${l.o}" points="${l.points.map((p) => `${x(p).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ')}"/>`).join('')}</svg>
      ${lines.map((l) => l.points.map((p) => `<i class="own-${l.o}" ${tipAttr({ d: fmtDate(p.date), rows: [[ctx.names[l.o], p.text, `own-${l.o}`]], note: lines.length > 1 ? ctx.names[l.o] : '' }, esc)} style="left:${x(p).toFixed(2)}%;top:${y(p.v).toFixed(2)}%"></i>`).join('')).join('')}</div></div>
    <div class="wk-dates"><small>${fmtDate(from)}</small><small>${span > 1 || pts.some((p) => p.date !== from) ? fmtDate(pts.reduce((a, p) => (p.date > a ? p.date : a), from)) : ''}</small></div>
    <div class="wk-bests">${lines.map((l) => `<p>${chip(l.o, ctx.names)} Best: <b>${esc(setText(l.best))}</b> <small>${fmtDate(l.best.date)}</small></p>`).join('')}</div></section>`;
}

function recentCard(ctx, span) {
  const list = ctx.d.workouts(people(ctx.filter));
  const shown = list.slice(0, ctx.state.allWorkouts ? 200 : 6);
  return `<section class="card ${span}"><header class="card-head"><div><h2>Done</h2><p class="sub">${list.length ? plural(list.length, 'workout') : 'Nothing yet'}</p></div></header>
    ${list.length ? `<ul class="wk-list">${shown.map((w) => { const n = new Set(ctx.d.sets(w.id).map((s) => nameKey(s.exercise))).size; return `<li><a href="#/workouts/${w.id}"><span><b>${esc(w.title)}</b><small>${[esc(fmtRelative(w.date)), w.minutes ? `${w.minutes} min` : '', n ? plural(n, 'exercise') : ''].filter(Boolean).join(' · ')}</small></span>${chip(w.owner, ctx.names)}</a></li>`; }).join('')}</ul>${list.length > shown.length ? '<button class="link more" data-action="allWorkouts">Show all</button>' : ''}`
      : '<p class="muted">Start a plan, or log a walk or a class. It counts here.</p>'}</section>`;
}

// ---------- One workout ----------
const show = (n) => (n == null ? '' : +Number(n).toFixed(2));
function fields(s) {
  const input = (name, label, v) => `<label><input data-f="${name}" data-change="setValue" inputmode="decimal" autocomplete="off" value="${show(v)}" aria-label="${label}"><small>${label}</small></label>`;
  if (s.kind === 'cardio') return input('km', 'km', s.km) + input('min', 'min', s.secs == null ? null : s.secs / 60);
  if (s.kind === 'time') return input('secs', 'sec', s.secs) + input('kg', 'kg', s.kg);
  return input('kg', 'kg', s.kg) + input('reps', 'reps', s.reps);
}
function readSet(row) {
  const out = {};
  for (const el of row.querySelectorAll('[data-f]')) {
    const raw = el.value.trim().replace(',', '.');
    const n = raw === '' ? null : Number(raw);
    if (n !== null && !(n >= 0)) throw new Error(`“${el.value}” is not a number.`);
    if (el.dataset.f === 'min') out.secs = n === null ? null : Math.round(n * 60);
    else out[el.dataset.f] = n !== null && ['reps', 'secs'].includes(el.dataset.f) ? Math.round(n) : n;
  }
  return out;
}

function workoutPage(w, ctx) {
  const { d } = ctx;
  const sets = d.sets(w.id);
  const open = w.status === 'open';
  const groups = [];
  for (const s of sets) { const g = groups.find((x) => x.key === nameKey(s.exercise)); if (g) g.sets.push(s); else groups.push({ key: nameKey(s.exercise), title: s.exercise, sets: [s] }); }
  const done = sets.filter((s) => s.done).length;
  const kg = sets.filter((s) => s.done && s.kind === 'reps').reduce((a, s) => a + (s.kg || 0) * (s.reps || 0), 0);
  const sub = open ? `${done} of ${plural(sets.length, 'set')} done` : [fmtDate(w.date), w.minutes ? `${w.minutes} min` : '', done ? plural(done, 'set') : '', kg ? `${Math.round(kg).toLocaleString('de-DE')} kg lifted in total` : ''].filter(Boolean).join(' · ');
  return `<a class="link tr-back" href="#/workouts">${icon('chevL', 15)} All workouts</a>
    <header class="page-head"><div><h1>${esc(w.title)}</h1><p class="lead">${sub}</p></div><div class="page-actions">${chip(w.owner, ctx.names)}<button class="btn ghost" data-action="editWorkout">${icon('pen', 14)} Edit</button>${open ? `<button class="btn primary" data-action="finishWorkout">${icon('check', 15)} Finish</button>` : ''}</div></header>
    ${w.notes ? `<p class="note wk-note">${esc(w.notes)}</p>` : ''}
    <div class="wk-session">${groups.map((g) => {
      const last = d.lastTime(w, g.title);
      const best = d.best(d.history(w.owner, g.title, w));
      return `<section class="card wk-ex"><header class="card-head"><div><h2>${esc(g.title)}</h2><p class="sub">${last.length ? `Last time (${esc(fmtRelative(last[0].date))}): ${last.map((s) => esc(setText(s))).join(', ')}` : 'First time'}</p></div></header>
        <ol class="wk-sets">${g.sets.map((s, i) => `<li class="${s.done ? 'done' : ''}" data-set="${s.id}"><span class="wk-n">${i + 1}</span>${fields(s)}${s.done && best && beats(s, best) ? `<span class="wk-best" title="Better than ever before">${icon('star', 15)}</span>` : ''}
          <span class="grow"></span>${open && s.done ? '' : `<button class="icon-btn small wk-x" data-action="removeSet" aria-label="Remove set ${i + 1}">${icon('close', 14)}</button>`}${open ? `<button class="tick" data-action="tickSet" role="checkbox" aria-checked="${!!s.done}" aria-label="Set ${i + 1} of ${esc(g.title)} done"><span></span></button>` : ''}</li>`).join('')}</ol>
        <button class="tp-add" data-action="addSet" data-from="${g.sets.at(-1).id}">${icon('plus', 14)} One more set</button></section>`;
    }).join('')}
      <section class="card wk-ex wk-more"><header class="card-head"><div><h2>Add an exercise</h2><p class="sub">For example: Squat 3x8 40 kg</p></div></header>
        <form class="gr-add" data-submit="addExercise"><input name="line" aria-label="Exercise with sets" placeholder="Name, sets and weight" autocomplete="off" enterkeyhint="done"><button class="icon-btn round" aria-label="Add">${icon('plus', 16)}</button></form></section></div>
    ${open && fx.rest?.id === w.id ? `<div class="wk-rest" role="status">${icon('pause', 15)} Rest <b class="num"></b></div>` : ''}`;
}

let restTimer = 0;
function mountRest(root) {
  clearInterval(restTimer);
  const el = root.querySelector('.wk-rest b');
  if (!el) return;
  const draw = () => {
    if (!el.isConnected) return clearInterval(restTimer);
    const s = Math.floor((Date.now() - fx.rest.at) / 1000);
    if (s > 600) { fx.rest = null; el.parentElement.remove(); return clearInterval(restTimer); }
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  draw();
  restTimer = setInterval(draw, 500);
}

export default {
  render(ctx) {
    if (location.hash.split('/')[2]) {
      const w = current(ctx);
      return w ? workoutPage(w, ctx) : empty('This workout is gone', 'Someone deleted it.', '<a class="btn" href="#/workouts">All workouts</a>');
    }
    const running = ctx.d.openWorkouts(people(ctx.filter));
    const progress = progressCard(ctx);
    return `${hero(ctx)}
      ${running.map((w) => `<button class="hh-alert wk-running" data-action="openHref" data-href="#/workouts/${w.id}">${icon('dumbbell', 17)}<span>${esc(ctx.names[w.owner])}: ${esc(w.title)}${w.date === today() ? '' : `, started ${esc(fmtRelative(w.date))}`}</span><small>Continue</small></button>`).join('')}
      <div class="bento">${plansCard(ctx)}${weekCard(ctx)}${progress}${recentCard(ctx, progress ? 'c4' : 'c12')}</div>`;
  },
  mount(root) { mountRest(root); },
  actions: {
    ...commonActions,
    ...activeActions,
    async addStarterPlan(el, ctx) {
      const s = STARTERS[Number(el.dataset.i)];
      await api.create('workout_plans', { ...s, owner: ctx.defaultOwner(), exercises: s.exercises.map(parseExercise) });
      await ctx.refresh();
      toast('Added. Tap the plan to change the exercises and days.', 'good');
    },
    pickExercise(el, ctx) { ctx.state.exercise = el.value; ctx.render(); },
    renameExercise: (el, ctx) => renameExerciseForm(ctx, el.dataset.name, (to) => { ctx.state.exercise = to; }),
    allWorkouts(el, ctx) { ctx.state.allWorkouts = true; ctx.render(); },
    editWorkout: (el, ctx) => workoutForm(ctx, current(ctx)),
    // Save without drawing the page again, so the next field keeps the cursor.
    async setValue(el, ctx) {
      const row = el.closest('[data-set]');
      const s = ctx.data.workout_sets.find((x) => x.id === Number(row.dataset.set));
      const old = s.kg;
      Object.assign(s, await api.update('workout_sets', s.id, readSet(row)));
      if (el.dataset.f !== 'kg' || s.done || s.kg === old) return;
      // A new weight also counts for the next open sets that had the same weight.
      for (const x of ctx.d.sets(s.workout_id).filter((y) => y.id > s.id && !y.done && y.kg === old && nameKey(y.exercise) === nameKey(s.exercise))) {
        Object.assign(x, await api.update('workout_sets', x.id, { kg: s.kg }));
        const field = document.querySelector(`[data-set="${x.id}"] [data-f=kg]`);
        if (field && field !== document.activeElement) field.value = show(x.kg);
      }
    },
    async tickSet(el, ctx) {
      const row = el.closest('[data-set]');
      const w = current(ctx);
      const done = el.getAttribute('aria-checked') !== 'true';
      const s = await api.update('workout_sets', row.dataset.set, { ...readSet(row), done });
      fx.rest = done ? { id: w.id, at: Date.now() } : fx.rest;
      // Compare with earlier workouts and with the other sets of this one.
      const before = [...ctx.d.history(w.owner, s.exercise, w), ...ctx.d.sets(w.id).filter((x) => x.done && x.id !== s.id && nameKey(x.exercise) === nameKey(s.exercise))];
      const isBest = done && ctx.d.history(w.owner, s.exercise, w).length > 0 && beats(s, ctx.d.best(before));
      await ctx.refresh();
      if (isBest) celebrate(`New best: ${s.exercise}, ${setText(s)}`);
    },
    async addSet(el, ctx) {
      const s = ctx.data.workout_sets.find((x) => x.id === Number(el.dataset.from));
      await api.create('workout_sets', { ...s, done: current(ctx).status === 'done' });
      await ctx.refresh();
    },
    async removeSet(el, ctx) { await api.remove('workout_sets', el.closest('[data-set]').dataset.set); await ctx.refresh(); },
    async addExercise(form, ctx) {
      if (!form.line.value.trim()) return;
      const x = parseExercise(form.line.value);
      if (!x.title) throw new Error('Write the name of the exercise too.');
      const w = current(ctx);
      const sets = ctx.d.sets(w.id);
      const same = sets.find((s) => nameKey(s.exercise) === nameKey(x.title));
      const last = ctx.d.lastTime(w, x.title);
      const plain = x.reps == null && x.secs == null && x.km == null; // only a name: take over the last time
      const kind = plain && last.length ? last[0].kind : x.kind;
      const count = plain && last.length ? last.length : x.sets;
      const pos = same ? same.pos : Math.max(-1, ...sets.map((s) => s.pos)) + 1;
      await api.create('workout_sets', Array.from({ length: count }, (_, i) => {
        const old = last[i] || last.at(-1) || {};
        return { workout_id: w.id, exercise: same?.exercise || last[0]?.exercise || x.title, kind, pos, reps: x.reps ?? old.reps ?? null, kg: x.kg ?? old.kg ?? null, secs: x.secs ?? old.secs ?? null, km: x.km ?? old.km ?? null, done: w.status === 'done' };
      }));
      await ctx.refresh();
      document.querySelector('[data-submit=addExercise] input')?.focus({ preventScroll: true });
    },
    async finishWorkout(el, ctx) {
      const w = await api.finishWorkout(current(ctx).id);
      fx.rest = null;
      xpFloat(el, XP.workout);
      await ctx.refresh();
      celebrate(`${w.title}: done in ${w.minutes} min.`);
    },
  },
};
