// Pieces used by more than one view: task rows, habit controls, the balance chart.
import { api, esc, chip, describeRecurrence, isRecurring, fmtRelative, fmtDate, daysBetween, today, bar, toast } from './lib.js';
import { taskForm, eventForm, habitForm, goalForm, bookForm, visionForm, mealForm, choreForm, recordForm, bucketForm, tripForm, personForm } from './forms.js';
import { describeEvery } from './chores.js';
import { nextPerson, together } from './who.js';
import { icon } from './icons.js';
import { XP } from './model.js';

// Short-lived UI memory between renders: which stones were just set, which glass was just poured.
export const fx = { bloomed: new Set(), pour: null, lit: null, moon: null, rest: null };

// "+10 XP" that floats up from where the person tapped.
export function xpFloat(source, amount) {
  if (!source?.getBoundingClientRect) return;
  const r = source.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'xp-float';
  el.textContent = `+${amount} XP`;
  el.style.left = `${r.left + r.width / 2}px`;
  el.style.top = `${r.top}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

const byId = (list, id) => list.find((x) => x.id === Number(id));

// Actions any view can use. Spread into a view's `actions`.
export const commonActions = {
  async toggleTask(el, ctx) {
    const res = await api.toggleTask(Number(el.dataset.id), el.dataset.date);
    if (res.done) xpFloat(el, XP.task);
    await ctx.refresh();
    if (res.done) celebrate();
  },
  addBook: (el, ctx) => bookForm(ctx, null, el.dataset.status ? { status: el.dataset.status } : {}),
  editBook: (el, ctx) => bookForm(ctx, byId(ctx.data.books, el.dataset.id)),
  addMeal: (el, ctx) => mealForm(ctx, null, el.dataset.date ? { date: el.dataset.date, slot: el.dataset.slot } : {}),
  editMeal: (el, ctx) => mealForm(ctx, byId(ctx.data.meals, el.dataset.id)),
  async planTonight(el, ctx) {
    await api.create('meals', { date: today(), slot: 'dinner', kind: 'cook', recipe_id: Number(el.dataset.id), owner: 'us' });
    await ctx.refresh();
    toast('Dinner is planned', 'good');
  },
  addChore: (el, ctx) => choreForm(ctx, null, el.dataset.kind === 'upkeep' ? { kind: 'upkeep', unit: 'year' } : {}),
  editChore: (el, ctx) => choreForm(ctx, byId(ctx.data.chores, el.dataset.id)),
  async doneChore(el, ctx) {
    const c = byId(ctx.data.chores, el.dataset.id);
    const owner = ctx.d.turn(c);
    fx.lit = ctx.d.homeLight();
    try { await api.choreDone({ chore_id: c.id, owner, date: today(), due: c.next_due }); } catch (e) { await ctx.refresh(); throw e; }
    xpFloat(el, XP.chore);
    await ctx.refresh();
    if (!ctx.d.choresDue().length) celebrate('All done at home. The lights are on.');
    else toast(`Done. Next: ${fmtRelative(byId(ctx.data.chores, c.id).next_due)}`, 'good');
  },
  async undoChore(el, ctx) { await api.choreUndo(Number(el.dataset.log)); await ctx.refresh(); toast('Taken back'); },
  async swapTurn(el, ctx) {
    const c = byId(ctx.data.chores, el.dataset.id);
    const turn = nextPerson(ctx.d.turn(c));
    await api.update('chores', c.id, { turn });
    await ctx.refresh();
    toast(`Now it is the turn of ${ctx.names[turn]}`);
  },
  addRecord: (el, ctx) => recordForm(ctx, null, { kind: el.dataset.kind }),
  editRecord: (el, ctx) => recordForm(ctx, byId(ctx.data.home_records, el.dataset.id)),
  openHref(el) { location.hash = el.dataset.href; },
  addTrip: (el, ctx) => tripForm(ctx),
  addPerson: (el, ctx) => personForm(ctx),
  // One tap: we talked today.
  async talked(el, ctx) {
    const p = ctx.d.person(el.dataset.id);
    if (ctx.d.talks(p.id)[0]?.date === today()) { toast('Already noted for today'); return; }
    await api.create('person_talks', { person_id: p.id, date: today(), owner: ctx.defaultOwner() });
    await ctx.refresh();
    toast(`Noted. You talked with ${p.name} today.`, 'good');
  },
  addBucket: (el, ctx) => bucketForm(ctx),
  editBucket: (el, ctx) => bucketForm(ctx, byId(ctx.data.bucket_items, el.dataset.id)),
  addVision: (el, ctx) => visionForm(ctx),
  editVision: (el, ctx) => visionForm(ctx, byId(ctx.data.vision_items, el.dataset.id)),
  addTask: (el, ctx) => taskForm(ctx, null, { goal_id: el.dataset.goal ? Number(el.dataset.goal) : '', due_date: el.dataset.date || '' }),
  editTask: (el, ctx) => taskForm(ctx, byId(ctx.data.tasks, el.dataset.id)),
  addEvent: (el, ctx) => eventForm(ctx, null, el.dataset.date ? { date: el.dataset.date } : {}),
  editEvent: (el, ctx) => eventForm(ctx, byId(ctx.data.events, el.dataset.id)),
  addGoal: (el, ctx) => goalForm(ctx, null, el.dataset.area ? { area: el.dataset.area } : {}),
  editGoal: (el, ctx) => goalForm(ctx, byId(ctx.data.goals, el.dataset.id)),
  addHabit: (el, ctx) => habitForm(ctx),
  editHabit: (el, ctx) => habitForm(ctx, byId(ctx.data.habits, el.dataset.id)),
  async habitStep(el, ctx) {
    const h = byId(ctx.data.habits, el.dataset.id);
    const date = el.dataset.date || today();
    const cur = ctx.d.habitValue(h.id, date);
    const step = Number(el.dataset.step);
    const next = h.kind === 'check' ? (cur >= 1 ? 0 : 1) : Math.max(0, cur + step);
    const wasMet = ctx.d.habitMet(h, date);
    if (h.display === 'water' && next > cur) fx.pour = { id: h.id, from: cur, at: Date.now() };
    if (h.display === 'water' && next < cur) fx.pour = { id: h.id, from: cur, at: Date.now(), down: true };
    const met = next >= (h.kind === 'count' ? h.target || 1 : 1);
    if (met && !wasMet) { fx.bloomed.add(h.id); xpFloat(el, XP.habit); }
    await api.setHabit(h.id, date, next);
    await ctx.refresh();
    if (met && !wasMet) celebrate(`${h.title}: done.`);
  },
};

let lastCelebration = 0;
export function celebrate(msg = 'Nice. One step closer.') {
  if (Date.now() - lastCelebration < 800) return;
  lastCelebration = Date.now();
  toast(msg, 'good');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  const colors = ['var(--metal)', 'var(--rose)', 'var(--sage)', 'var(--sand)', 'var(--sky)', 'var(--peach)'];
  for (let i = 0; i < 36; i++) {
    const p = document.createElement('i');
    if (i % 2) p.className = 'petal-bit';
    p.style.left = `${50 + (Math.random() - 0.5) * 30}%`;
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', `${(Math.random() - 0.5) * 520}px`);
    p.style.setProperty('--dy', `${-220 - Math.random() * 260}px`);
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    p.style.animationDelay = `${Math.random() * 80}ms`;
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1600);
}

export function taskRow(t, date, ctx, { showDate = false, hideGoal = false } = {}) {
  const done = ctx.d.isDone(t, date);
  const goal = t.goal_id && !hideGoal ? ctx.d.goal(t.goal_id) : null;
  const steps = ctx.d.taskSteps(t, date);
  const overdue = !isRecurring(t) && t.due_date && t.due_date < today() && !done;
  const meta = [
    t.time ? esc(t.time) : '',
    isRecurring(t) ? esc(describeRecurrence(t)) : showDate && t.due_date ? esc(fmtRelative(t.due_date)) : '',
    t.minutes ? `${t.minutes} min` : '',
    steps.length ? `${steps.filter((s) => s.done).length} of ${steps.length} steps` : '',
    goal ? `<span class="meta-goal">↳ ${esc(goal.title)}</span>` : '',
  ].filter(Boolean).join(' · ');
  return `<li class="task ${done ? 'done' : ''}">
    <button class="tick" data-action="toggleTask" data-id="${t.id}" data-date="${date}" role="checkbox" aria-checked="${done}" aria-label="Mark “${esc(t.title)}” ${done ? 'not done' : 'done'}"><span></span></button>
    <button class="task-body" data-action="editTask" data-id="${t.id}">
      <span class="task-title">${esc(t.title)}${overdue ? ' <em class="badge late">overdue</em>' : ''}</span>
      ${meta ? `<span class="task-meta">${meta}</span>` : ''}
    </button>
    ${chip(t.owner, ctx.names)}
  </li>`;
}

// Whose turn it is. For shared chores a tap swaps the turn.
export function turnChip(c, ctx) {
  const who = ctx.d.turn(c);
  if (c.share !== 'alternate' || !together()) return chip(who, ctx.names);
  return `<button class="chip chip-${who} turn-chip" data-action="swapTurn" data-id="${c.id}" title="Give the turn to ${esc(ctx.names[nextPerson(who)])}" aria-label="Turn of ${esc(ctx.names[who])}. Give the turn to ${esc(ctx.names[nextPerson(who)])}.">${esc(ctx.names[who])}${icon('swap', 13)}</button>`;
}
export function choreRow(c, ctx, { last = true } = {}) {
  const t = today();
  const log = last ? ctx.d.lastDone(c.id) : null;
  const meta = [describeEvery(c), c.minutes ? `${c.minutes} min` : '', log ? `last ${fmtRelative(log.date).replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase())}${together() ? ` by ${ctx.names[log.owner]}` : ''}` : ''].filter(Boolean).join(' · ');
  return `<li class="task chore">
    <button class="tick" data-action="doneChore" data-id="${c.id}" aria-label="Mark “${esc(c.title)}” done"><span></span></button>
    <button class="task-body" data-action="editChore" data-id="${c.id}"><span class="task-title">${esc(c.title)}${c.next_due < t ? ' <em class="badge late">overdue</em>' : ''}</span>
      <span class="task-meta">${c.next_due > t ? `<b>${esc(fmtRelative(c.next_due))}</b> · ` : ''}${esc(meta)}</span></button>
    ${turnChip(c, ctx)}</li>`;
}
// A chore that was done today, with a way to take it back.
export function choreDoneRow(l, ctx) {
  const c = byId(ctx.data.chores, l.chore_id);
  return `<li class="task done"><span class="tick" aria-hidden="true"><span></span></span><span class="task-body"><span class="task-title">${esc(c?.title)}</span></span>${chip(l.owner, ctx.names)}
    ${ctx.d.lastDone(l.chore_id)?.id === l.id ? `<button class="icon-btn small" data-action="undoChore" data-log="${l.id}" aria-label="Take back “${esc(c?.title)}”">${icon('undo', 15)}</button>` : ''}</li>`;
}
export function recordNote(r) {
  if (!r.expires_on) return 'No end date';
  const n = daysBetween(today(), r.expires_on);
  if (n < 0) return `Ended ${fmtDate(r.expires_on)}`;
  if (n === 0) return 'Ends today';
  return n <= 60 ? `${n} day${n === 1 ? '' : 's'} left` : `Until ${fmtDate(r.expires_on)}`;
}

// Trips and birthdays open their own page. Other events open the editor.
export const openAttrs = (e) => (e.href ? `data-action="openHref" data-href="${esc(e.href)}"` : `data-action="editEvent" data-id="${e.id}"`);
export const PERSON_COLORS = ['peach', 'lavender', 'sage', 'rose', 'sky', 'sand'];
export const personColor = (p) => PERSON_COLORS[p.id % PERSON_COLORS.length];
// "in 9 days", used for birthdays and trips
export const inDays = (n) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);

export function habitControl(h, ctx, date = today()) {
  const v = ctx.d.habitValue(h.id, date);
  const met = ctx.d.habitMet(h, date);
  const streak = ctx.d.habitStreak(h);
  const icon = h.icon ? `<span class="habit-icon" aria-hidden="true">${esc(h.icon)}</span>` : '';
  const right = h.kind === 'count'
    ? `<div class="stepper"><button class="step" data-action="habitStep" data-id="${h.id}" data-date="${date}" data-step="-1" aria-label="Less">−</button>
        <span class="step-val"><b>${+v.toFixed(2)}</b>/${+h.target}</span>
        <button class="step" data-action="habitStep" data-id="${h.id}" data-date="${date}" data-step="1" aria-label="More">+</button></div>`
    : `<button class="habit-check ${met ? 'on' : ''}" data-action="habitStep" data-id="${h.id}" data-date="${date}" role="checkbox" aria-checked="${met}" aria-label="${esc(h.title)}">${met ? '✓' : ''}</button>`;
  return `<div class="habit-row ${met ? 'met' : ''}">
    ${icon}
    <button class="habit-name" data-action="editHabit" data-id="${h.id}">
      <span>${esc(h.title)}</span>
      <small>${streak ? `🔥 ${streak} day${streak === 1 ? '' : 's'}` : h.kind === 'count' ? esc(h.unit || '') : 'Start a streak'}</small>
    </button>
    ${right}
    ${h.kind === 'count' ? bar(v / (h.target || 1), 'thin habit-bar') : ''}
  </div>`;
}

// Flower of life: one petal per life area, length = score / 10.
// series: [{owner, scores}] drawn on top of each other.
export function flower(areas, series, size = 280, { labels = true } = {}) {
  const c = size / 2;
  const R = size * (labels ? 0.34 : 0.46);
  const n = areas.length || 1;
  const petals = (scores, cls) => areas.map((a, i) => {
    const s = Math.max(0, Math.min(10, Number(scores?.[a.key]) || 0)) / 10;
    if (!s) return '';
    const len = R * s;
    const w = Math.max(6, (Math.PI * R / n) * 0.9 * Math.max(0.45, s));
    const ang = (i / n) * 360 - 90;
    return `<ellipse class="petal ${cls}" cx="${c + len / 2}" cy="${c}" rx="${len / 2}" ry="${w / 2}" transform="rotate(${ang} ${c} ${c})"><title>${esc(a.label)}: ${Math.round(s * 10)}/10</title></ellipse>`;
  }).join('');
  const rings = [0.25, 0.5, 0.75, 1].map((f) => `<circle cx="${c}" cy="${c}" r="${R * f}" class="flower-ring"/>`).join('');
  const spokes = areas.map((_, i) => {
    const a = ((i / n) * 360 - 90) * Math.PI / 180;
    return `<line x1="${c}" y1="${c}" x2="${c + Math.cos(a) * R}" y2="${c + Math.sin(a) * R}" class="flower-spoke"/>`;
  }).join('');
  const text = labels ? areas.map((a, i) => {
    const ang = ((i / n) * 360 - 90) * Math.PI / 180;
    const x = c + Math.cos(ang) * (R + 14);
    const y = c + Math.sin(ang) * (R + 14);
    const anchor = Math.abs(Math.cos(ang)) < 0.2 ? 'middle' : Math.cos(ang) > 0 ? 'start' : 'end';
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" class="flower-label">${esc(a.label)}</text>`;
  }).join('') : '';
  return `<svg class="flower" viewBox="${labels ? -60 : 0} 0 ${size + (labels ? 120 : 0)} ${size}" role="img" aria-label="Life balance flower">
    ${rings}${spokes}${series.map((s) => petals(s.scores, 'petal-' + s.owner)).join('')}
    <circle cx="${c}" cy="${c}" r="4" class="flower-core"/>${text}</svg>`;
}

// Short lines for the "thought of the day" card. Written for this app.
const THOUGHTS = [
  'Small steps, done often, beat big plans done once.',
  'Rest is part of the plan, not a break from it.',
  'You do not need a perfect week. You need the next step.',
  'Progress you can see is progress you will keep.',
  'Do the easy version today. Tomorrow will thank you.',
  'A goal shared is a goal half carried.',
  'Five calm minutes still count.',
  'Money saved is a future decision you already made.',
  'Missed a day? Then today is day one again. That is fine.',
  'Plan the week. Live the day kindly.',
  'Done is lighter than perfect.',
  'Celebrate the small wins. They add up to the big ones.',
];
export const thoughtOfDay = () => {
  const n = Math.floor(Date.now() / 86400000);
  return THOUGHTS[n % THOUGHTS.length];
};
