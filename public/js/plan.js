// "What now?", the morning plan and the evening look back. Used by Today and by the Plan page.
import { api, esc, today, addDays, isoDow, DOW, fmtRelative, fmtDate, toast, visible, isRecurring, chip, weekStart } from './lib.js';
import { icon } from './icons.js';
import { PEOPLE, OWNERS, isPerson, together, allOfYou } from './who.js';
import { celebrate, taskRow, choreRow, choreDoneRow } from './shared.js';
import { activeActions } from './active.js';
import { taskForm, eventForm } from './forms.js';
import { parseSteps, stepLine, nameKey, stepsOf } from './rules.js';
import { weekDays, weekToPlan, dayLoad, fullDays, fillWith, lightestDay, waiting, suggest, things, load, eventsOn, usualTime, leftovers, span, ENERGY, MAX_PICKS, GUESS } from './planning.js';

const store = (key) => ({
  get() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(v) { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); },
});
const running = store('year-dashboard-focus');
const asked = store('year-dashboard-now');
const low = (date) => fmtRelative(date).replace(/^(Today|Tomorrow|Yesterday)$/, (x) => x.toLowerCase());
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Whose plan this is: the person chosen at the top, else the person who is signed in.
export function planner(ctx) {
  if (isPerson(ctx.filter)) return ctx.filter;
  return ctx.user;
}

function windowFor(title, cls = '') {
  document.querySelector('dialog.pl-win')?.remove();
  const dlg = document.createElement('dialog');
  dlg.className = `modal modal-sm pl-win ${cls}`;
  dlg.innerHTML = `<div class="rt-box"><header class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-x aria-label="Close">${icon('close', 18)}</button></header><div class="pl-body"></div></div>`;
  document.body.appendChild(dlg);
  const body = dlg.querySelector('.pl-body');
  let busy = false;
  const w = {
    dlg, body, onClose: null,
    close() { if (!dlg.isConnected) return; dlg.close(); dlg.remove(); w.onClose?.(); },
    // One tap at a time, and every error in plain sight.
    on(handlers) {
      dlg.addEventListener('click', async (e) => {
        if (e.target === dlg || e.target.closest('[data-x]')) return w.close();
        const b = e.target.closest('[data-do]');
        if (!b || busy) return;
        busy = true;
        try { await handlers[b.dataset.do]?.(b); } catch (err) { console.error(err); toast(err.message, 'bad'); }
        busy = false;
      });
    },
  };
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); w.close(); });
  dlg.showModal();
  return w;
}
const pick = (name, list, value) => `<div class="pl-chips" role="radiogroup">${list.map(([v, l]) => `<label class="pl-chip"><input type="radio" name="${name}" value="${v}" ${String(v) === String(value) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const chosen = (el, name) => el.querySelector(`[name="${name}"]:checked`)?.value;

// ---------- Finish and move ----------
async function finish(ctx, x) {
  await ctx.refresh(); // the other phone may have done it already
  if (x.kind === 'task') {
    const t = ctx.data.tasks.find((k) => k.id === x.id);
    if (t && !ctx.d.isDone(t, x.date)) await api.toggleTask(t.id, x.date);
  } else if (x.kind === 'chore') {
    const c = ctx.data.chores.find((k) => k.id === x.id);
    if (c && c.next_due <= x.date) await api.choreDone({ chore_id: c.id, owner: ctx.d.turn(c), date: x.date, due: c.next_due });
  }
  await ctx.refresh();
}
const moveTask = (t, patch) => api.update('tasks', t.id, { state: 'open', ...patch });

// ---------- What now? ----------
export function whatNow(ctx, { key = null } = {}) {
  const who = planner(ctx);
  let say = { minutes: 15, energy: 'normal', ...asked.get() };
  let skip = [];
  let x = null;
  const w = windowFor('What now?');
  const start = (minutes) => {
    if (x.kind === 'routine') { const el = { dataset: { id: String(x.id) } }; w.close(); activeActions.runRoutine(el, ctx); return; }
    running.set({ key: x.key, kind: x.kind, id: x.id, title: x.title, date: today(), started: Date.now(), ends: Date.now() + minutes * 60000 });
    w.close();
    openFocus(ctx);
  };
  const ask = () => {
    w.body.innerHTML = `<h3 class="pl-q">How much time do you have?</h3>${pick('minutes', [[5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hour']], say.minutes)}
      <h3 class="pl-q">How much energy?</h3>${pick('energy', ENERGY, say.energy)}
      <footer class="modal-actions"><button class="btn primary wide pl-big" data-do="show">Show me one thing</button></footer>`;
  };
  const show = () => {
    x = suggest(ctx.d, who, { ...say, skip })[0];
    if (!x) {
      w.body.innerHTML = `<div class="rt-now"><h3>${skip.length ? 'That was everything' : 'Nothing is open'}</h3><p class="muted">${skip.length ? 'Not now is a fine answer too.' : 'Rest, or add something you want to do.'}</p></div>
        <footer class="modal-actions">${skip.length ? '<button class="btn" data-do="again">Show them again</button>' : '<button class="btn" data-do="add">Add a task</button>'}<span class="grow"></span><button class="btn primary" data-x>Close</button></footer>`;
      return;
    }
    const step = x.kind === 'task' ? ctx.d.taskSteps(x.ref, today()).find((s) => !s.done) : null;
    w.body.innerHTML = `<div class="rt-now"><p class="sub">${esc(x.why)}</p><h3>${esc(x.title)}</h3>
      <p class="muted">${x.minutes ? `About ${span(x.minutes)}` : 'No time set'}${step ? `. First: <b>${esc(step.title)}</b>` : ''}</p>
      ${x.fits ? '' : `<p class="pl-soft">You do not have to finish it. ${span(say.minutes)} is a good start.</p>`}</div>
      <footer class="modal-actions pl-stack"><button class="btn primary wide pl-big" data-do="start">${icon('play', 15)} Start${x.kind === 'routine' ? '' : `, ${span(say.minutes)}`}</button>
        <div class="pl-two"><button class="btn" data-do="skip">Not now</button>${x.kind === 'task' ? '<button class="btn" data-do="smaller">Make it smaller</button>' : ''}</div></footer>`;
    w.body.querySelector('[data-do=start]').focus();
  };
  const smaller = () => {
    const now = stepsOf(x.ref);
    w.body.innerHTML = `<p class="muted">${esc(x.title)}</p><h3 class="pl-q">What is the first tiny step?</h3><p class="muted">Something you can do in 2 minutes, for example “Open the letter”. One step per line.</p>
      <textarea class="pl-steps" rows="5" aria-label="Small steps, one per line">${esc(now.map(stepLine).join('\n'))}</textarea>
      <footer class="modal-actions"><button class="btn ghost" data-do="back">${icon('chevL', 15)} Back</button><span class="grow"></span><button class="btn primary" data-do="saveSteps">Save and start</button></footer>`;
    const box = w.body.querySelector('textarea');
    if (!matchMedia('(pointer: coarse)').matches) { box.focus(); box.setSelectionRange(0, 0); } // see showWindow
  };
  w.on({
    show() { say = { minutes: Number(chosen(w.body, 'minutes')), energy: chosen(w.body, 'energy') }; asked.set(say); show(); },
    skip() { skip.push(x.key); show(); },
    again() { skip = []; show(); },
    back: show,
    start: () => start(say.minutes),
    smaller,
    add() { w.close(); taskForm(ctx, null, { due_date: today() }); },
    async saveSteps() {
      const text = w.body.querySelector('textarea').value;
      const steps = withTicks(parseSteps(text), stepsOf(x.ref));
      if (!steps.length) throw new Error('Write one small step.');
      await api.update('tasks', x.id, { steps });
      await ctx.refresh();
      start(Math.min(say.minutes, 15));
    },
  });
  if (key) { x = things(ctx.d, who, today(), { routines: true }).find((k) => k.key === key); if (x) { say.minutes = x.minutes || say.minutes; start(say.minutes); return; } }
  ask();
}
// Keeps the ticks of steps that are still there.
export const withTicks = (next, old) => next.map((s) => ({ ...s, done_on: old.find((o) => nameKey(o.title) === nameKey(s.title))?.done_on || null }));

// ---------- The running timer ----------
let tick = 0;
const clockText = (f) => { const s = Math.ceil((f.ends - Date.now()) / 1000); return s > 0 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'Time is up'; };
function current() {
  const f = running.get();
  if (f && (Date.now() - f.started > 6 * 3600000 || f.date !== today())) { running.set(null); return null; }
  return f;
}
// A small pill on every page, so a running task is never lost.
export function focusPill(ctx) {
  const f = current();
  let el = document.querySelector('.fc-pill');
  clearInterval(tick);
  if (!f) { el?.remove(); return; }
  if (!el) { el = document.createElement('button'); el.className = 'fc-pill'; el.addEventListener('click', () => openFocus(ctx)); document.body.appendChild(el); }
  el.innerHTML = `<i></i><span>${esc(f.title)}</span><b class="num"></b>`;
  const paint = () => {
    const now = current();
    if (!now) { focusPill(ctx); return; }
    const text = clockText(now);
    el.querySelector('b').textContent = text;
    el.classList.toggle('over', now.ends <= Date.now());
    const big = document.querySelector('.fc-clock');
    if (big) { big.textContent = text; big.classList.toggle('over', now.ends <= Date.now()); document.querySelector('.fc-up').hidden = now.ends > Date.now(); }
  };
  paint();
  tick = setInterval(paint, 500);
}
export function openFocus(ctx) {
  const f = current();
  if (!f) { focusPill(ctx); return; }
  const item = () => (f.kind === 'task' ? ctx.data.tasks : ctx.data.chores).find((k) => k.id === f.id);
  if (!item()) { running.set(null); focusPill(ctx); toast('This one is not in the list any more.'); return; }
  const w = windowFor('One thing', 'fc-win');
  const minutes = () => Math.max(1, Math.round((Date.now() - f.started) / 60000));
  const draw = () => {
    const steps = f.kind === 'task' ? ctx.d.taskSteps(item(), f.date) : [];
    w.body.innerHTML = `<div class="rt-now"><h3>${esc(f.title)}</h3><p class="rt-clock fc-clock num"></p><p class="pl-soft fc-up" hidden>Done? Or 5 more minutes? Both are good.</p></div>
      ${steps.length ? `<ul class="tasks fc-steps">${steps.map((s) => `<li class="task ${s.done ? 'done' : ''}"><button class="tick" data-do="step" data-step="${esc(s.title)}" role="checkbox" aria-checked="${s.done}" aria-label="${esc(s.title)}"><span></span></button><span class="task-body"><span class="task-title">${esc(s.title)}</span></span>${s.minutes ? `<small class="rt-min">${s.minutes} min</small>` : ''}</li>`).join('')}</ul>` : ''}
      <footer class="modal-actions pl-stack"><button class="btn primary wide pl-big" data-do="done">${icon('check', 15)} Done</button><div class="pl-two"><button class="btn" data-do="more">5 more minutes</button><button class="btn" data-do="stop">Stop for now</button></div></footer>`;
    focusPill(ctx);
  };
  w.on({
    async step(b) { await api.taskStep({ task_id: f.id, date: f.date, step: b.dataset.step, done: b.getAttribute('aria-checked') !== 'true' }); await ctx.refresh(); if (item()) draw(); else w.close(); },
    more() { f.ends = Math.max(f.ends, Date.now()) + 5 * 60000; running.set(f); focusPill(ctx); },
    stop() { running.set(null); w.close(); focusPill(ctx); toast(`Good. ${plural(minutes(), 'minute')} count.`, 'good'); },
    async done() { const n = minutes(); await finish(ctx, f); running.set(null); w.close(); focusPill(ctx); celebrate(`${f.title}: done in ${plural(n, 'minute')}.`); },
  });
  draw();
  w.dlg.querySelector('[data-do=done]').focus();
}

// ---------- Where should this task go? ----------
const dayChips = (from) => Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((date) => `<button class="pl-day" data-do="day" data-date="${date}"><b>${DOW[isoDow(date) - 1]}</b><small>${Number(date.slice(8))}.${Number(date.slice(5, 7))}.</small></button>`).join('');
const moreDays = (from) => `<div class="pl-days">${dayChips(from)}</div><label class="pl-date">Another date <span class="dt is-empty"><input type="date" min="${today()}"><span aria-hidden="true">Choose a date</span></span></label>`;
export function moveSheet(ctx, t) {
  const w = windowFor('When?');
  w.body.innerHTML = `<p class="muted">${esc(t.title)}</p>${moreDays(today())}
    <div class="pl-two">${t.state === 'someday' && !t.due_date ? '' : '<button class="btn" data-do="someday">Some day</button>'}<button class="btn" data-do="drop">Let it go</button></div>
    <footer class="modal-actions"><button class="btn ghost" data-do="edit">Edit task</button><span class="grow"></span><button class="btn ghost" data-do="done">${icon('check', 15)} It is done</button></footer>`;
  const go = async (patch, text) => { await moveTask(t, patch); w.close(); await ctx.refresh(); toast(text, 'good'); };
  w.on({
    day: (b) => go({ due_date: b.dataset.date }, `Moved to ${low(b.dataset.date)}`),
    someday: () => go({ due_date: null, state: 'someday' }, 'Parked. You find it on the Plan page.'),
    drop: () => go({ state: 'dropped' }, 'Let go. You can bring it back on the Plan page.'),
    edit() { w.close(); taskForm(ctx, t); },
    async done() { await finish(ctx, { kind: 'task', id: t.id, date: today() }); w.close(); celebrate(); },
  });
  w.body.addEventListener('change', (e) => { if (e.target.type === 'date' && e.target.value >= today()) go({ due_date: e.target.value }, `Moved to ${fmtDate(e.target.value)}`).catch((err) => toast(err.message, 'bad')); });
}

// ---------- Evening: close the day ----------
export function closeDay(ctx) {
  const who = planner(ctx);
  const date = today();
  const next = addDays(date, 1);
  const list = leftovers(ctx.d, who, date);
  let i = 0;
  const undo = [];
  let later = false;
  const w = windowFor('Close the day');
  const ask = () => {
    if (i >= list.length) return end();
    const x = list[i];
    w.body.innerHTML = `<div class="rt-now"><p class="sub">${i + 1} of ${list.length} still open</p><h3>${esc(x.title)}</h3>${x.late ? `<p class="muted">It was planned for ${esc(low(x.ref.due_date))}.</p>` : ''}</div>
      ${later ? `${moreDays(next)}<footer class="modal-actions"><button class="btn ghost" data-do="notLater">${icon('chevL', 15)} Back</button></footer>`
        : `<div class="pl-choices"><button class="btn primary" data-do="tomorrow">Tomorrow</button><button class="btn" data-do="later">Another day</button><button class="btn" data-do="someday">Some day</button><button class="btn" data-do="drop">Let it go</button></div>
      <footer class="modal-actions">${undo.length ? `<button class="btn ghost" data-do="undo">${icon('undo', 15)} Undo</button>` : ''}<span class="grow"></span><button class="btn ghost" data-do="did">${icon('check', 15)} I did it</button></footer>`}`;
    w.body.querySelector('.btn.primary')?.focus();
  };
  const end = () => {
    const events = eventsOn(ctx.d, who, next);
    const plan = things(ctx.d, who, next).filter((x) => x.dated);
    const full = load(ctx.d, who, next);
    w.body.innerHTML = `<h3 class="pl-q">${list.length ? 'Nothing is left over.' : 'Nothing is left over today.'} Tomorrow:</h3>
      ${events.length || plan.length ? `<ul class="pl-list">${events.map((e) => `<li><b>${esc(e.start_time || 'All day')}</b><span>${esc(e.title)}</span></li>`).join('')}${plan.slice(0, 6).map((x) => `<li><b>${x.minutes ? span(x.minutes) : '–'}</b><span>${esc(x.title)}</span></li>`).join('')}${plan.length > 6 ? `<li><b></b><span class="muted">and ${plan.length - 6} more</span></li>` : ''}</ul>${plan.length ? `<p class="muted">About ${span(full.minutes)} of tasks.</p>` : ''}` : '<p class="muted">A free day.</p>'}
      <footer class="modal-actions pl-stack"><button class="btn primary wide pl-big" data-do="close">Close the day</button><div class="pl-two">${undo.length ? `<button class="btn ghost" data-do="undo">${icon('undo', 15)} Undo</button>` : ''}<button class="btn" data-do="three">Pick three for tomorrow</button></div></footer>`;
  };
  const step = async (run, back) => { await run(); undo.push(back); later = false; i++; await ctx.refresh(); ask(); };
  const move = (patch) => { const { ref: t } = list[i]; return step(() => moveTask(t, patch), () => api.update('tasks', t.id, { due_date: t.due_date, state: t.state || 'open' })); };
  const seal = async () => { await api.upsert('day_plans', { owner: who, date, closed: true }); w.close(); await ctx.refresh(); };
  w.on({
    tomorrow: () => move({ due_date: next }),
    day: (b) => move({ due_date: b.dataset.date }),
    someday: () => move({ due_date: null, state: 'someday' }),
    drop: () => move({ state: 'dropped' }),
    did: () => { const x = list[i]; return step(() => finish(ctx, { ...x, date }), async () => { if (ctx.d.isDone(x.ref, date)) await api.toggleTask(x.id, date); }); },
    later() { later = true; ask(); },
    notLater() { later = false; ask(); },
    async undo() { await undo.at(-1)(); undo.pop(); i--; await ctx.refresh(); ask(); },
    async close() { await seal(); celebrate('The day is closed. Rest well.'); },
    async three() { await seal(); planDay(ctx, next, who); },
  });
  w.body.addEventListener('change', (e) => {
    if (e.target.type === 'date' && e.target.value >= today()) move({ due_date: e.target.value }).catch((err) => toast(err.message, 'bad'));
  });
  ask();
}

// ---------- Morning: pick up to three things ----------
export function planDay(ctx, date = today(), person = null) {
  const who = person || planner(ctx);
  let picks;
  let minutes;
  const w = windowFor(date === today() ? 'Three things for today' : `Three things for ${date === addDays(today(), 1) ? 'tomorrow' : low(date)}`);
  const read = () => {
    const plan = ctx.d.dayPlan(who, date);
    picks = (plan?.picks || []).filter((k) => things(ctx.d, who, date).some((x) => x.key === k) || isPickDone(ctx, k, date));
    minutes = plan?.minutes || usualTime(ctx.data.day_plans, who, date);
  };
  const open = () => { // for a later day, tasks without a date can be picked too
    const list = things(ctx.d, who, date);
    if (date !== today()) for (const t of ctx.data.tasks) if (!t.due_date && !isRecurring(t) && t.state !== 'someday' && t.goal_id == null && visible(t, who) && !ctx.d.isDoneOnce(t)) list.push({ key: `task-${t.id}`, kind: 'task', id: t.id, ref: t, title: t.title, minutes: t.minutes || null, owner: t.owner, late: 0, dated: false, movable: true });
    return list.sort((a, b) => b.dated - a.dated || b.late - a.late || (a.time || '99').localeCompare(b.time || '99'));
  };
  const draw = () => {
    const list = open();
    const events = eventsOn(ctx.d, who, date).filter((e) => e.start_time);
    const full = load(ctx.d, who, date, picks);
    const over = minutes && full.minutes > minutes;
    const rest = list.filter((x) => x.dated && x.movable && !x.time && !picks.includes(x.key));
    w.body.innerHTML = `${events.length ? `<p class="muted pl-events">${icon('calendar', 14)}<span>${events.map((e) => `${esc(e.start_time)} ${esc(e.title)}`).join(' · ')}</span></p>` : ''}
      ${list.length ? `<ul class="pl-pick">${list.map((x) => { const on = picks.includes(x.key); return `<li><button data-do="pick" data-key="${x.key}" role="checkbox" aria-checked="${on}" class="${on ? 'on' : ''}"><i>${on ? picks.indexOf(x.key) + 1 : ''}</i><span>${esc(x.title)}<small>${[x.late ? 'late' : x.time ? esc(x.time) : x.dated ? '' : 'any day', x.kind === 'chore' ? 'chore' : '', x.minutes ? span(x.minutes) : ''].filter(Boolean).join(' · ')}</small></span></button></li>`; }).join('')}</ul>` : '<p class="muted pl-empty">Nothing is planned. Add one small thing.</p>'}
      <button class="link pl-add" data-do="add">${icon('plus', 14)} Add a task</button>
      <h3 class="pl-q">How much free time do you have?</h3>${pick('time', [[30, '30 min'], [60, '1 h'], [120, '2 h'], [240, '4 h'], [480, '8 h']], minutes)}
      ${full.count ? `<div class="pl-load ${over ? 'over' : ''}"><p>${over ? `The day holds about <b>${span(full.minutes)}</b>, but you have ${span(minutes)}.` : `About <b>${span(full.minutes)}</b> planned${minutes ? ', and it fits' : ''}.`}${full.guessed ? ` <small>${full.guessed === 1 ? 'One thing has' : `${full.guessed} things have`} no time, so I count ${GUESS} min.</small>` : ''}</p>${over && rest.length ? `<button class="btn small" data-do="clear">Move ${rest.length === 1 ? 'the other one' : `the other ${rest.length}`} to the next day</button>` : ''}</div>` : ''}
      <footer class="modal-actions"><button class="btn primary wide pl-big" data-do="save">${picks.length ? `Start with ${picks.length === 1 ? 'this one' : `these ${picks.length}`}` : 'Save'}</button></footer>`;
  };
  read();
  w.on({
    pick(b) {
      const k = b.dataset.key;
      if (picks.includes(k)) picks = picks.filter((p) => p !== k);
      else if (picks.length >= MAX_PICKS) { toast('Three is enough. Clear one first.'); return; }
      else picks = [...picks, k];
      keepScroll(draw);
    },
    async clear() {
      const rest = open().filter((x) => x.dated && x.movable && !x.time && !picks.includes(x.key));
      for (const x of rest) await moveTask(x.ref, { due_date: addDays(date, 1) });
      await ctx.refresh();
      draw();
      toast(`Moved ${plural(rest.length, 'task')} to the next day`, 'good');
    },
    async add() { await savePlan(); w.close(); taskForm(ctx, null, { due_date: date, owner: who }, async () => { await ctx.refresh(); planDay(ctx, date, who); }); },
    async save() { await savePlan(); w.close(); await ctx.refresh(); toast(picks.length ? 'Good. Begin with number 1.' : 'Saved', 'good'); },
  });
  const savePlan = () => api.upsert('day_plans', { owner: who, date, picks, minutes: minutes || null });
  const keepScroll = (fn) => { const y = w.dlg.scrollTop; fn(); w.dlg.scrollTop = y; };
  w.body.addEventListener('change', (e) => {
    if (e.target.name === 'time') { minutes = Number(e.target.value); keepScroll(draw); }
  });
  draw();
}

// ---------- Sunday: plan the week together ----------
// Four steps: appointments, tasks without a day, days that are too full, one shared goal.
// The lists are made new after every tap, so several phones can be open at the same time.
export function planWeek(ctx, start = weekToPlan()) {
  const days = weekDays(start).filter((x) => x >= today());
  const old = ctx.d.weekPlan(start);
  let step = 0;
  let goal = old?.goal || '';
  let moving = null; // the task that gets another day in step 3
  const left = new Set(); // tasks that stay without a day
  const fine = new Set(); // full days that are fine like this
  const undo = [];
  const w = windowFor(`Plan ${start > today() ? 'next' : 'this'} week${together() ? ' together' : ''}`, 'wk-win');
  const dayName = (date) => new Date(`${date}T12:00`).toLocaleDateString('en-GB', { weekday: 'long' });
  const queue = () => waiting(ctx.data, ctx.d).filter((t) => !left.has(t.id));
  const tooFull = () => fullDays(ctx.data, ctx.d, start).filter((x) => x.movable.length && !fine.has(`${x.owner}|${x.date}`));
  const undoButton = () => (undo.length ? `<button class="btn ghost" data-do="undo">${icon('undo', 15)} Undo</button>` : '');
  const chips = (t) => {
    const others = days.filter((x) => x !== t.due_date);
    const best = lightestDay(ctx.data, ctx.d, t, others);
    return `<div class="pl-days">${days.map((date) => { const f = fillWith(ctx.data, ctx.d, t, date); return `<button class="pl-day ${date === best ? 'best' : ''} ${f > 1 ? 'over' : ''}" data-do="day" data-date="${date}" ${date === t.due_date ? 'disabled' : ''} aria-label="${dayName(date)}${f > 1 ? ', too full' : ''}"><b>${DOW[isoDow(date) - 1]}</b><small>${Number(date.slice(8))}.</small><i><u style="height:${Math.round(Math.min(1, f) * 100)}%"></u></i></button>`; }).join('')}</div>
      ${best ? `<p class="muted pl-best">${dayName(best)} has the most room.</p>` : ''}`;
  };
  const views = [
    () => {
      const list = days.map((date) => [date, eventsOn(ctx.d, 'all', date)]).filter(([, e]) => e.length);
      return `<h3 class="pl-q">What is already fixed?</h3>${list.length ? `<ul class="pl-list wk-events">${list.map(([date, events]) => `<li><b>${DOW[isoDow(date) - 1]}</b><div>${events.map((e) => `<p>${e.start_time ? `${esc(e.start_time)} ` : ''}${esc(e.title)} ${chip(e.owner, ctx.names)}</p>`).join('')}</div></li>`).join('')}</ul>` : '<p class="muted">No appointments yet.</p>'}
        <button class="link pl-add" data-do="event">${icon('plus', 14)} Add an appointment</button>
        <footer class="modal-actions"><button class="btn primary wide pl-big" data-do="next">That is all</button></footer>`;
    },
    () => {
      const list = queue();
      const t = list[0];
      if (!t) return null;
      return `<div class="rt-now"><p class="sub">${list.length === 1 ? 'The last one' : `${list.length} tasks`} without a day</p><h3>${esc(t.title)}</h3><p class="muted">${[t.minutes ? `About ${span(t.minutes)}` : '', t.due_date ? `It was planned for ${esc(low(t.due_date))}` : ''].filter(Boolean).join('. ')}</p></div>
        <div class="seg mini pl-who" role="radiogroup" aria-label="Who does it" ${together() ? '' : 'hidden'}>${OWNERS.map((o) => `<label class="seg-opt dot-${o}"><input type="radio" name="wkOwner" value="${o}" ${o === t.owner ? 'checked' : ''}><span>${esc(ctx.names[o])}</span></label>`).join('')}</div>
        ${chips(t)}
        <div class="pl-two"><button class="btn" data-do="leave">Not this week</button><button class="btn" data-do="drop">Let it go</button></div>
        <footer class="modal-actions">${undoButton()}<span class="grow"></span><button class="btn ghost" data-do="next">Skip the rest</button></footer>`;
    },
    () => {
      const x = tooFull()[0];
      if (!x) return null;
      const t = moving && x.movable.find((k) => k.id === moving);
      return `<h3 class="pl-q">${dayName(x.date)} is too full for ${esc(ctx.names[x.owner])}</h3><p class="muted">About ${span(x.minutes)} of tasks. ${x.guessed ? `I count on ${span(x.limit)} of free time.` : `There were ${span(x.limit)} free last time.`}</p>
        ${t ? `<p class="wk-move">Move <b>${esc(t.title)}</b> to:</p>${chips(t)}<footer class="modal-actions"><button class="btn ghost" data-do="notMove">${icon('chevL', 15)} Back</button></footer>`
          : `<p class="wk-move">Which one can move?</p><ul class="pl-pick">${x.movable.map((k) => `<li><button data-do="move" data-id="${k.id}"><span>${esc(k.title)}<small>${[k.time ? esc(k.time) : '', k.minutes ? span(k.minutes) : `no time set, I count ${GUESS} min`, k.owner === 'us' && together() ? allOfYou() : ''].filter(Boolean).join(' · ')}</small></span></button></li>`).join('')}</ul>
        <footer class="modal-actions">${undoButton()}<span class="grow"></span><button class="btn" data-do="fine" data-key="${x.owner}|${x.date}">It is fine like this</button></footer>`}`;
    },
    () => {
      const ideas = ctx.data.goals.filter((g) => (g.owner === 'us' || !together()) && ctx.d.goalProgress(g) < 1).slice(0, 3);
      return `<h3 class="pl-q">${together() ? 'What do you want together this week?' : 'What matters most this week?'}</h3><p class="muted">One thing is enough. It stays on Today${together() ? ` for ${allOfYou()}` : ''}.</p>
        <input class="wk-goal" maxlength="120" value="${esc(goal)}" placeholder="Cook at home twice" aria-label="Goal for the week" enterkeyhint="done">
        ${ideas.length ? `<p class="muted pl-best">From your goals:</p><div class="pl-loose">${ideas.map((g) => `<button class="pl-task own-us" data-do="idea" data-text="${esc(g.title)}"><span>${esc(g.title)}</span></button>`).join('')}</div>` : ''}
        <div class="wk-sum">${PEOPLE.map((o) => { const all = days.map((date) => dayLoad(ctx.data, ctx.d, o, date)); return `<p>${chip(o, ctx.names)} <b>${span(all.reduce((a, x) => a + x.minutes, 0))}</b> of tasks${all.some((x) => x.full) ? `, ${plural(all.filter((x) => x.full).length, 'full day')}` : ''}</p>`; }).join('')}</div>
        <footer class="modal-actions pl-stack"><button class="btn primary wide pl-big" data-do="save">Finish the plan</button><div class="pl-two">${undoButton()}<button class="btn ghost" data-do="restart">From the start</button></div></footer>`;
    },
  ];
  const draw = () => {
    let html = views[step]();
    while (html === null) html = views[++step](); // nothing to do in this step
    w.body.innerHTML = `<ol class="wk-steps" aria-label="Step ${step + 1} of 4">${['Fixed', 'Tasks', 'Balance', 'Goal'].map((x, i) => `<li class="${i < step ? 'past' : i === step ? 'now' : ''}">${x}</li>`).join('')}</ol>${html}`;
    w.dlg.scrollTop = 0;
  };
  // Every change can be taken back, and Undo returns to the step it came from.
  const act = async (run, back) => { const from = step; await run(); undo.push({ back, from }); moving = null; await ctx.refresh(); draw(); };
  const change = (t, patch) => act(() => moveTask(t, patch), () => api.update('tasks', t.id, { due_date: t.due_date, state: t.state || 'open' }));
  const target = () => (step === 1 ? queue()[0] : ctx.data.tasks.find((t) => t.id === moving));
  const again = async () => { await ctx.refresh(); if (w.dlg.isConnected) draw(); };
  w.on({
    event: () => eventForm(ctx, null, { date: days[0], owner: together() ? 'us' : 'me' }, again),
    next() { step++; draw(); },
    day: (b) => change(target(), { due_date: b.dataset.date }),
    leave() { const { id } = target(); return act(() => left.add(id), () => left.delete(id)); },
    drop: () => change(target(), { state: 'dropped' }),
    move(b) { moving = Number(b.dataset.id); draw(); },
    notMove() { moving = null; draw(); },
    fine(b) { const k = b.dataset.key; return act(() => fine.add(k), () => fine.delete(k)); },
    async undo() { goal = w.body.querySelector('.wk-goal')?.value ?? goal; const { back, from } = undo.at(-1); await back(); undo.pop(); step = from; moving = null; await ctx.refresh(); draw(); },
    idea(b) { goal = b.dataset.text; w.body.querySelector('.wk-goal').value = goal; },
    restart() { goal = w.body.querySelector('.wk-goal').value; step = 0; left.clear(); fine.clear(); draw(); },
    async save() {
      goal = w.body.querySelector('.wk-goal').value.trim();
      const now = ctx.d.weekPlan(start);
      await api.upsert('week_plans', { week: start, goal: goal || null, planned: true, goal_done: !!goal && goal === now?.goal && !!now.goal_done });
      w.close();
      await ctx.refresh();
      celebrate('The week is planned. Well done.');
    },
  });
  w.body.addEventListener('change', async (e) => {
    if (e.target.name !== 'wkOwner') return;
    try { await api.update('tasks', target().id, { owner: e.target.value }); await again(); } catch (err) { toast(err.message, 'bad'); }
  });
  w.body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.wk-goal')) { e.preventDefault(); w.body.querySelector('[data-do=save]').click(); } });
  draw();
}
// The shared goal of this week, with a tick.
export function weekGoal(ctx) {
  const p = ctx.shows('plan') && ctx.d.weekPlan(weekStart(today()));
  if (!p?.goal) return '';
  return `<div class="wk-line ${p.goal_done ? 'done' : ''}"><button class="tick" data-action="weekGoal" data-id="${p.id}" role="checkbox" aria-checked="${!!p.goal_done}" aria-label="${esc(p.goal)}"><span></span></button><div><small>This week${together() ? ', together' : ''}</small><b>${esc(p.goal)}</b></div></div>`;
}

// ---------- The three of today ----------
const idOf = (key) => Number(key.split('-')[1]);
export function isPickDone(ctx, key, date = today()) {
  if (key.startsWith('chore-')) return ctx.d.choreLogsOn(date).some((l) => l.chore_id === idOf(key));
  const t = ctx.data.tasks.find((x) => x.id === idOf(key));
  return !!t && ctx.d.isDone(t, date);
}
export function threeToday(ctx) {
  const who = planner(ctx);
  const plan = ctx.d.dayPlan(who, today());
  const rows = (plan?.picks || []).map((k) => {
    const id = idOf(k);
    if (k.startsWith('chore-')) {
      const c = ctx.data.chores.find((x) => x.id === id);
      const log = ctx.d.choreLogsOn(today()).find((l) => l.chore_id === id);
      return c && { key: k, done: !!log, html: log ? choreDoneRow(log, ctx) : choreRow(c, ctx, { last: false }) };
    }
    const t = ctx.data.tasks.find((x) => x.id === id);
    if (!t || (t.due_date > today() && !isRecurring(t)) || (t.state === 'someday' && !t.due_date)) return null; // moved away
    return { key: k, done: ctx.d.isDone(t, today()), html: taskRow(t, today(), ctx) };
  }).filter(Boolean);
  return { who, plan, rows, done: rows.filter((r) => r.done).length };
}
// The one planning step that fits the clock.
function hint(ctx, { plan, rows }) {
  if (!ctx.shows('plan')) return '';
  const h = new Date().getHours();
  const sunday = isoDow(today()) === 7 && !ctx.d.weekPlan(weekToPlan())?.planned;
  return dayHint({ plan, rows }, h) + (sunday ? `<button class="btn" data-action="planTheWeek">${icon('calendar', 15)} Plan the week</button>` : '');
}
function dayHint({ plan, rows }, h) {
  if (h >= 18) return plan?.closed ? '' : `<button class="btn" data-action="closeDay">${icon('moon', 15)} Close the day</button>`;
  return rows.length ? '' : `<button class="btn" data-action="planDay">${icon('star', 15)} Pick three</button>`;
}
export function nextMoveCard(ctx) {
  const t = today();
  const three = threeToday(ctx);
  const tasks = ctx.d.tasksOn(t, ctx.filter);
  const keys = new Set(three.rows.map((r) => r.key));
  const rest = tasks.filter((x) => !keys.has(`task-${x.id}`));
  const list = (rows) => `<ul class="tasks">${rows.map((x) => taskRow(x, t, ctx, { showDate: true })).join('')}</ul>`;
  const sub = three.rows.length ? `${three.done} of ${three.rows.length} for ${esc(ctx.names[three.who])}` : tasks.length ? `${tasks.filter((x) => ctx.d.isDone(x, t)).length} of ${tasks.length} done` : 'Nothing planned';
  return `<section class="card next-move c4">
    <header class="card-head"><div><h2>${three.rows.length ? 'Your three' : 'Your next move'}</h2><p class="sub">${sub}</p></div>
      <button class="icon-btn round" data-action="addTask" data-date="${t}" aria-label="Add task">${icon('plus', 16)}</button></header>
    <div class="pl-now"><button class="btn primary" data-action="whatNow">${icon('sparkle', 15)} What now?</button>${hint(ctx, three)}</div>
    ${weekGoal(ctx)}
    ${three.rows.length ? `<ul class="tasks">${three.rows.map((r) => r.html).join('')}</ul>${rest.length ? `<details class="pl-rest" ${ctx.state.restOpen ? 'open' : ''}><summary>${plural(rest.length, 'more task')} today</summary>${list(rest)}</details>` : ''}`
      : tasks.length ? list(tasks) : '<p class="muted">A free day. Add a task, or enjoy it.</p>'}
  </section>`;
}

export const planActions = {
  whatNow: (el, ctx) => (current() ? openFocus(ctx) : whatNow(ctx)),
  planDay: (el, ctx) => planDay(ctx, el.dataset.date || today()),
  closeDay: (el, ctx) => closeDay(ctx),
  planTheWeek: (el, ctx) => planWeek(ctx, el.dataset.start),
  async weekGoal(el, ctx) {
    const done = el.getAttribute('aria-checked') !== 'true';
    await api.update('week_plans', Number(el.dataset.id), { goal_done: done });
    await ctx.refresh();
    if (done) celebrate(together() ? 'You did it, together.' : 'You did it.');
  },
  moveTask: (el, ctx) => moveSheet(ctx, ctx.data.tasks.find((t) => t.id === Number(el.dataset.id))),
};
