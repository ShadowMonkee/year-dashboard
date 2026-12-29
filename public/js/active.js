// Routines, workouts and challenges: actions and cards that both Today and their own pages use.
import { api, esc, today, chip, toast, choose, fmtRelative, bar } from './lib.js';
import { icon } from './icons.js';
import { PEOPLE, isPerson, together } from './who.js';
import { celebrate, xpFloat, fx } from './shared.js';
import { XP } from './model.js';
import { showStones } from './stones.js';
import { routineForm, planForm, workoutForm, challengeForm } from './forms.js';
import { PARTS, partNow, exercisesOf, exerciseTarget, challengePeople, challengeEnd } from './rules.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Workouts belong to one person, so "Us" shows those of everyone.
export const people = (filter) => (filter === 'us' ? 'all' : filter);

// ---------- Routines ----------
export function stepRow(r, s, ctx, date = today()) {
  const done = ctx.d.stepDone(r, date, s.title);
  return `<li class="task rt-step ${done ? 'done' : ''}"><button class="tick" data-action="checkStep" data-id="${r.id}" data-step="${esc(s.title)}" role="checkbox" aria-checked="${done}" aria-label="${esc(s.title)}"><span></span></button>
    <span class="task-body"><span class="task-title">${esc(s.title)}</span></span>${s.minutes ? `<small class="rt-min">${s.minutes} min</small>` : ''}</li>`;
}
export function stepsNow(ctx) {
  const list = ctx.d.routinesOn(today(), ctx.filter).map((r) => ctx.d.routineSteps(r, today()));
  return { done: list.reduce((a, x) => a + x.done, 0), total: list.reduce((a, x) => a + x.steps.length, 0) };
}

export function showPond(host, ctx, top = 0, wait = 0) {
  const { done, total } = stepsNow(ctx);
  return showStones(host, { key: `${today()}|${ctx.filter}|${total}`, done, total, top, wait });
}
// When the picture is scrolled away, a small one comes down for a moment.
let peekTimer = 0;
async function peek(ctx) {
  const page = document.querySelector('.st-host');
  if (!page || page.getBoundingClientRect().bottom > 130) return;
  clearTimeout(peekTimer);
  let el = document.querySelector('.st-peek');
  const wait = el && !el.classList.contains('out') ? 0 : 380; // first the picture, then the hop
  if (!el) {
    el = document.createElement('div');
    el.className = 'st-peek';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  el.classList.remove('out');
  const pond = showPond(el, ctx, 100, wait);
  await pond.arrived();
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => { el.classList.add('out'); peekTimer = setTimeout(() => el.remove(), 350); }, 900);
}

// One step at a time, with a timer for steps that have minutes.
function runRoutine(ctx, r) {
  const date = today();
  const { steps } = ctx.d.routineSteps(r, date);
  const ticked = new Set(steps.filter((s) => ctx.d.stepDone(r, date, s.title)).map((s) => s.title));
  const already = ticked.size === steps.length;
  let i = Math.max(0, steps.findIndex((s) => !ticked.has(s.title)));
  let started = Date.now();
  let changed = false;
  let sending = false;
  const dlg = document.createElement('dialog');
  dlg.className = 'modal modal-sm rt-run';
  dlg.innerHTML = `<div class="rt-box"><header class="modal-head"><h2>${esc(r.title)}</h2><button type="button" class="icon-btn" data-x aria-label="Close">${icon('close', 18)}</button></header>
    <div class="rt-pond"></div><div class="rt-body"></div></div>`;
  document.body.appendChild(dlg);
  const key = `run|${r.id}|${started}`;
  const pond = () => showStones(dlg.querySelector('.rt-pond'), { key, done: ticked.size, total: steps.length, top: 100 });
  const clock = () => {
    const el = dlg.querySelector('.rt-clock');
    if (!el) return;
    const left = steps[i].minutes * 60 - Math.floor((Date.now() - started) / 1000);
    el.textContent = left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Time is up';
    el.classList.toggle('over', left <= 0);
  };
  const timer = setInterval(clock, 500);
  const close = async () => { clearInterval(timer); dlg.close(); dlg.remove(); if (changed) await ctx.refresh(); };
  const draw = () => {
    const s = steps[i];
    const then = steps.find((x, k) => k > i && !ticked.has(x.title));
    dlg.querySelector('.rt-body').innerHTML = `<div class="rt-now"><p class="sub">Step ${i + 1} of ${steps.length}</p><h3>${esc(s.title)}</h3>${s.minutes ? '<p class="rt-clock num"></p>' : ''}</div>
      <p class="rt-next">${then ? `Then: ${esc(then.title)}` : 'This is the last step'}</p>
      <footer class="modal-actions">${i ? `<button class="btn ghost" data-back>${icon('chevL', 15)} Back</button>` : ''}<span class="grow"></span><button class="btn" data-skip>Skip</button><button class="btn primary" data-done>${icon('check', 15)} Done</button></footer>`;
    clock();
    dlg.querySelector('[data-done]').focus();
  };
  const next = async () => {
    const after = steps.findIndex((s, k) => k > i && !ticked.has(s.title)); // steps that are ticked already are not asked again
    if (after > 0) { i = after; started = Date.now(); draw(); return; }
    await close();
    const open = steps.length - ticked.size;
    if (!open && !already) celebrate(`${r.title}: done. +${XP.routine} XP`);
    else if (open) toast(`${plural(open, 'step')} left open. You can tick ${open === 1 ? 'it' : 'them'} later.`);
  };
  dlg.addEventListener('click', async (e) => {
    if (e.target === dlg || e.target.closest('[data-x]')) return close();
    if (sending) return;
    if (e.target.closest('[data-back]')) { i--; started = Date.now(); draw(); }
    if (e.target.closest('[data-skip]')) await next();
    if (e.target.closest('[data-done]')) {
      sending = true;
      try {
        await api.checkStep({ routine_id: r.id, date, step: steps[i].title, done: true });
        ticked.add(steps[i].title);
        changed = true;
        const { arrived } = pond();
        if (steps.every((s, k) => k <= i || ticked.has(s.title))) { dlg.querySelectorAll('.rt-body button').forEach((b) => { b.disabled = true; }); await arrived(); } // see the cat arrive
        if (dlg.isConnected) await next();
      } catch (err) { toast(err.message, 'bad'); }
      sending = false;
    }
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  draw();
  dlg.showModal();
  pond();
  dlg.querySelector('[data-done]').focus();
}

// ---------- Actions ----------
export const activeActions = {
  addRoutine: (el, ctx) => routineForm(ctx),
  editRoutine: (el, ctx) => routineForm(ctx, ctx.d.routine(el.dataset.id)),
  runRoutine: (el, ctx) => runRoutine(ctx, ctx.d.routine(el.dataset.id)),
  async checkStep(el, ctx) {
    const r = ctx.d.routine(el.dataset.id);
    const was = ctx.d.routineDone(r, today());
    await api.checkStep({ routine_id: r.id, date: today(), step: el.dataset.step, done: el.getAttribute('aria-checked') !== 'true' });
    await ctx.refresh();
    peek(ctx);
    if (!was && ctx.d.routineDone(ctx.d.routine(r.id), today())) { xpFloat(document.querySelector(`[data-action=editRoutine][data-id="${r.id}"]`), XP.routine); celebrate(`${r.title}: done.`); }
  },
  addPlan: (el, ctx) => planForm(ctx),
  editPlan: (el, ctx) => planForm(ctx, ctx.d.plan(el.dataset.id)),
  logWorkout: (el, ctx) => workoutForm(ctx),
  async startPlan(el, ctx) {
    const plan = ctx.d.plan(el.dataset.id);
    const who = plan.owner !== 'us' ? plan.owner : isPerson(ctx.filter) ? ctx.filter : !together() ? 'me' : await choose('Who trains?', PEOPLE.map((o) => {
      const last = ctx.d.workouts(o)[0];
      return [o, ctx.names[o], last ? `Last workout: ${fmtRelative(last.date)}` : 'First workout'];
    }));
    if (!who) return;
    const w = await api.startWorkout({ plan_id: plan.id, owner: who, date: today() });
    fx.rest = null;
    await ctx.refresh();
    location.hash = `#/workouts/${w.id}`;
  },
  addChallenge: (el, ctx) => challengeForm(ctx),
  editChallenge: (el, ctx) => challengeForm(ctx, ctx.d.challenge(el.dataset.id)),
  // On the page a tap goes: done, missed, empty. The big button for today goes: done, empty.
  async markDay(el, ctx) {
    const c = ctx.d.challenge(el.dataset.id);
    const { date, who } = el.dataset;
    const old = ctx.d.challengeMark(c, date, who);
    const status = !old ? 'done' : old.status === 'done' ? (el.dataset.cycle ? 'missed' : null) : el.dataset.cycle ? null : 'done';
    fx.moon = status === 'done' ? `${c.id}|${date}|${who}` : null;
    if (status) await api.upsert('challenge_logs', { challenge_id: c.id, date, owner: who, status });
    else await api.remove('challenge_logs', old.id);
    if (status === 'done') xpFloat(el, XP.challengeDay);
    await ctx.refresh();
    fx.moon = null;
    if (status !== 'done') return;
    if (date === challengeEnd(c) && ctx.d.challengeWon(c, who)) celebrate(`${ctx.names[who]} won: ${c.title}!${c.reward ? ` Reward: ${c.reward}` : ''}`);
    else { const n = ctx.d.challengeStreak(c, who); toast(n > 1 ? `${n} days in a row for ${ctx.names[who]}` : `Marked for ${ctx.names[who]}`, 'good'); }
  },
};

// ---------- Cards on Today ----------
const cardHead = (title, sub, page, label) => `<header class="card-head"><div><h2>${title}</h2><p class="sub">${sub}</p></div><a class="link" href="#/${page}">${label}</a></header>`;

// The routine that fits the time of day. Falls back to one that is still open.
export function routineCard(ctx) {
  const list = ctx.d.routinesOn(today(), ctx.filter);
  if (!list.length) return '';
  const open = list.filter((r) => !ctx.d.routineDone(r, today()));
  const r = open.find((x) => x.part === partNow()) || open[0];
  if (!r) return `<section class="card c4">${cardHead('Routines', `${list.length} of ${list.length} done`, 'routines', 'Routines')}<p class="muted">Every routine of today is done.</p></section>`;
  const { steps, done } = ctx.d.routineSteps(r, today());
  return `<section class="card c4">${cardHead(esc(r.title), `${PARTS.find(([k]) => k === r.part)?.[1] || ''} · ${done} of ${plural(steps.length, 'step')}`, 'routines', 'Routines')}
    <ul class="tasks">${steps.slice(0, 8).map((s) => stepRow(r, s, ctx)).join('')}</ul>${steps.length > 8 ? `<a class="link more" href="#/routines">${steps.length - 8} more</a>` : ''}
    <div class="rt-foot"><button class="btn primary small" data-action="runRoutine" data-id="${r.id}">${icon('play', 13)} ${done ? 'Continue' : 'Start'}</button>${open.length > 1 ? `<small class="muted">${plural(open.length - 1, 'more routine')} today</small>` : ''}<span class="grow"></span>${chip(r.owner, ctx.names)}</div></section>`;
}

export function moveCard(ctx) {
  const { d } = ctx;
  const f = people(ctx.filter);
  const running = d.openWorkouts(f);
  const done = d.workouts(f).filter((w) => w.date === today());
  const busy = [...running, ...done];
  // A shared plan stays until everyone in view has trained.
  const plans = d.plansOn(today(), ctx.filter).filter((p) => (p.owner === 'us' ? (f === 'all' ? PEOPLE : [f]) : [p.owner]).some((o) => !busy.some((w) => w.plan_id === p.id && w.owner === o)));
  if (!running.length && !done.length && !plans.length) return '';
  return `<section class="card c4">${cardHead('Training', plans.length || running.length ? 'Today is a training day' : 'Done for today', 'workouts', 'Workouts')}
    ${running.map((w) => `<button class="hh-alert" data-action="openHref" data-href="#/workouts/${w.id}">${icon('dumbbell', 16)}<span>${esc(ctx.names[w.owner])}: ${esc(w.title)}</span><small>Continue</small></button>`).join('')}
    ${plans.map((p) => `<div class="wk-today"><div><b>${esc(p.title)}</b><small>${exercisesOf(p).slice(0, 4).map((x) => esc(`${x.title} ${exerciseTarget(x)}`.trim())).join(' · ')}</small></div><button class="btn primary small" data-action="startPlan" data-id="${p.id}">${icon('play', 13)} Start</button></div>`).join('')}
    ${done.map((w) => `<a class="wk-done" href="#/workouts/${w.id}">${icon('check', 15)}<span>${esc(w.title)}</span><small>${w.minutes ? `${w.minutes} min` : ''}</small>${chip(w.owner, ctx.names)}</a>`).join('')}</section>`;
}

export function dayButton(c, who, ctx, date = today()) {
  const mark = ctx.d.challengeMark(c, date, who)?.status;
  return `<button class="ch-btn ${mark || ''}" data-action="markDay" data-id="${c.id}" data-date="${date}" data-who="${who}" aria-pressed="${mark === 'done'}"><i class="moon ${mark || 'open'} ${fx.moon === `${c.id}|${date}|${who}` ? 'just' : ''}"></i>${esc(ctx.names[who])}</button>`;
}
export function challengeCard(ctx) {
  const list = ctx.d.challenges('now', ctx.filter);
  if (!list.length) return '';
  const waiting = ctx.d.challengesWaiting(ctx.filter).length;
  return `<section class="card c4">${cardHead('Challenges', waiting ? together() ? 'Tap your name when you did it today' : 'Tap it when you did it today' : 'All marked for today', 'challenges', 'Challenges')}
    <ul class="ch-mini">${list.slice(0, 4).map((c) => { const n = ctx.d.challengeDay(c); return `<li><div class="row-between"><b>${esc(c.title)}</b><small>Day ${n} of ${c.days}</small></div>${bar(n / c.days, 'thin')}<div class="row-gap wrap">${challengePeople(c).map((who) => dayButton(c, who, ctx)).join('')}</div></li>`; }).join('')}</ul>${list.length > 4 ? `<a class="link more" href="#/challenges">${list.length - 4} more</a>` : ''}</section>`;
}
