// Routines: ordered checklists for the morning, the day and the evening.
import { api, esc, today, addDays, chip, toast, DOW, isoDow, fmtRelative } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions } from '../shared.js';
import { activeActions, stepRow, stepsNow, showPond } from '../active.js';
import { PARTS } from '../rules.js';

// One tap adds these.
const STARTERS = [
  { title: 'Slow morning', part: 'morning', steps: [['Drink a glass of water'], ['Make the bed'], ['Stretch', 5], ['Breakfast', 15], ['Look at the plan for today', 2]] },
  { title: 'End of work', part: 'day', days: [1, 2, 3, 4, 5], steps: [['Write down what is open', 3], ['Pick the first task for tomorrow', 2], ['Close the laptop']] },
  { title: 'Calm evening', part: 'evening', steps: [['Tidy the living room', 10], ['Put out clothes for tomorrow', 3], ['Charge the phone outside the bedroom'], ['Read', 15]] },
  { title: 'Sunday reset', part: 'day', days: [7], steps: [['Plan the meals of the week', 10], ['Start the laundry', 5], ['Look at the calendar', 10], ['Do the weekly check-in', 10]] },
];

function week(r, ctx) {
  const t = today();
  return `<div class="rt-week" role="img" aria-label="Last 7 days">${Array.from({ length: 7 }, (_, i) => addDays(t, i - 6)).map((date) => {
    const on = ctx.d.routineOn(r, date);
    const done = ctx.d.routineDone(r, date);
    return `<span class="${done ? 'on' : ''} ${on || done ? '' : 'off'} ${date === t ? 'is-today' : ''}" title="${fmtRelative(date)}: ${done ? 'done' : on ? 'not finished' : 'not planned'}"><i></i>${DOW[isoDow(date) - 1][0]}</span>`;
  }).join('')}</div>`;
}
const daysText = (r) => { const n = (r.days || []).length; return !n || n === 7 ? 'Every day' : r.days.join() === '1,2,3,4,5' ? 'Weekdays' : r.days.map((x) => DOW[x - 1]).join(', '); };

function card(r, ctx, resting) {
  const { steps, done } = ctx.d.routineSteps(r, today());
  const minutes = steps.reduce((a, s) => a + (s.minutes || 0), 0);
  const streak = ctx.d.routineStreak(r);
  const complete = !resting && ctx.d.routineDone(r, today());
  return `<section class="card rt-card ${complete ? 'is-done' : ''}">
    <header class="card-head"><div><h2>${esc(r.title)}</h2><p class="sub">${[PARTS.find(([k]) => k === r.part)?.[1], daysText(r), minutes ? `about ${minutes} min` : '', streak ? `${streak} in a row` : ''].filter(Boolean).join(' · ')}</p></div>
      <div class="row-gap">${chip(r.owner, ctx.names)}<button class="icon-btn round" data-action="editRoutine" data-id="${r.id}" aria-label="Edit ${esc(r.title)}">${icon('more', 16)}</button></div></header>
    ${resting ? `<p class="muted">${steps.map((s) => esc(s.title)).join(' · ')}</p>` : `<ul class="tasks">${steps.map((s) => stepRow(r, s, ctx)).join('')}</ul>`}
    <div class="rt-foot">${resting ? '' : complete ? `<span class="tp-ok">${icon('check', 15)} Done today</span>` : `<button class="btn primary small" data-action="runRoutine" data-id="${r.id}">${icon('play', 13)} ${done ? 'Continue' : 'Start'}</button>`}<span class="grow"></span>${week(r, ctx)}</div></section>`;
}

export default {
  render(ctx) {
    const { d } = ctx;
    const t = today();
    const all = d.routines(ctx.filter);
    const now = d.routinesOn(t, ctx.filter);
    const rest = all.filter((r) => !now.includes(r));
    const { done, total } = stepsNow(ctx);
    const left = STARTERS.map((s, i) => [s, i]).filter(([s]) => !ctx.data.routines.some((r) => r.title === s.title));
    const text = !all.length ? 'A few small steps, always in the same order. Then you do not have to think.' : !total ? 'No routine for today.' : done >= total ? 'You are across. Every step of today is done.' : `${done} of ${total} steps today. Each one is a stone across the water.`;
    return `<section class="dusk"><div class="st-host"></div><div class="dusk-text"><h1>Routines</h1><p>${text}</p><div class="dusk-actions"><button class="btn glassy" data-action="addRoutine">${icon('plus', 15)} New routine</button></div></div></section>
      ${now.length ? `<section class="bk-section"><h2>Today</h2><div class="rt-grid">${now.map((r) => card(r, ctx)).join('')}</div></section>` : ''}
      ${rest.length ? `<section class="bk-section"><h2>Not today</h2><div class="rt-grid">${rest.map((r) => card(r, ctx, true)).join('')}</div></section>` : ''}
      ${left.length ? `<section class="bk-section"><h2>${all.length ? 'More ideas' : 'Start with one of these'}</h2><div class="rt-ideas">${left.map(([s, i]) => `<button class="choice" data-action="addStarterRoutine" data-i="${i}"><b>${icon('plus', 14)} ${s.title}</b><small>${s.steps.map(([x]) => x).join(' · ')}</small></button>`).join('')}</div></section>` : ''}`;
  },
  mount(root, ctx) { showPond(root.querySelector('.st-host'), ctx); },
  actions: {
    ...commonActions,
    ...activeActions,
    async addStarterRoutine(el, ctx) {
      const s = STARTERS[Number(el.dataset.i)];
      await api.create('routines', { ...s, owner: ctx.defaultOwner(), steps: s.steps.map(([title, minutes]) => ({ title, minutes: minutes || null })) });
      await ctx.refresh();
      toast('Added. Tap the dots to change the steps.', 'good');
    },
  },
};
