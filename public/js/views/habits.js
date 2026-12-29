// Habits: today's controls, this week, and a 12-week pixel grid per habit.
import { esc, today, addDays, weekStart, DOW, visible, chip, empty, fmtDate } from '../lib.js';
import { commonActions } from '../shared.js';
import { habitTile, habitTimer, consistencyCard } from '../widgets.js';
import { gem } from '../gem.js';
import { icon } from '../icons.js';

const WEEKS = 12;

function grid(h, ctx) {
  const { d } = ctx;
  const t = today();
  const start = addDays(weekStart(t), -(WEEKS - 1) * 7);
  let cells = '';
  for (let w = 0; w < WEEKS; w++) {
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, w * 7 + i);
      if (date > t) { cells += '<i class="px future"></i>'; continue; }
      if (!d.habitAppliesOn(h, date)) { cells += '<i class="px off"></i>'; continue; }
      const v = d.habitValue(h.id, date);
      const frac = h.kind === 'count' ? Math.min(1, v / (h.target || 1)) : v >= 1 ? 1 : 0;
      const lvl = frac >= 1 ? 4 : frac >= 0.66 ? 3 : frac >= 0.33 ? 2 : frac > 0 ? 1 : 0;
      cells += `<i class="px l${lvl}" title="${fmtDate(date)}: ${h.kind === 'count' ? `${+v}/${+h.target}` : v >= 1 ? 'done' : 'not done'}"></i>`;
    }
  }
  return `<div class="pixels" style="--weeks:${WEEKS}" aria-label="Last ${WEEKS} weeks">${cells}</div>`;
}

function week(h, ctx) {
  const ws = weekStart(today());
  return `<div class="week-dots">${DOW.map((label, i) => {
    const date = addDays(ws, i);
    const applies = ctx.d.habitAppliesOn(h, date);
    const met = applies && ctx.d.habitMet(h, date);
    const future = date > today();
    return `<button class="wd ${met ? 'met' : ''} ${!applies ? 'off' : ''} ${date === today() ? 'is-today' : ''}" ${future || !applies ? 'disabled' : ''}
      data-action="habitStep" data-id="${h.id}" data-date="${date}" data-step="1" title="${label} ${fmtDate(date)}"><span>${label[0]}</span></button>`;
  }).join('')}</div>`;
}

export default {
  render(ctx) {
    const { data, d } = ctx;
    const habits = data.habits.filter((h) => !h.archived && visible(h, ctx.filter));
    const head = `<header class="page-head">
      <div><p class="eyebrow">Health & routines</p><h1>Habits</h1><p class="lead">Tap to log. Tap a day this week to fill in one you forgot.</p></div>
      <div class="page-actions"><button class="btn primary" data-action="addHabit">+ New habit</button></div>
    </header>`;
    if (!habits.length) return head + empty('No habits yet', 'Pick something small enough to do on a bad day: a glass of water, 10 minutes of stretching, one page.', '<button class="btn primary" data-action="addHabit">Add a habit</button>');

    const t = today();
    const todays = d.habitsOn(t, ctx.filter);
    const rest = habits.filter((h) => !todays.includes(h));
    return head + `<div class="bento">
      <section class="card c12">
        <header class="card-head"><div><h2>Today</h2><p class="sub">${todays.filter((h) => d.habitMet(h, t)).length} of ${todays.length} done${rest.length ? ` · ${rest.length} resting today` : ''}</p></div></header>
        <div class="tiles wide">${todays.map((h) => habitTile(h, ctx)).join('')}</div>
      </section>
      ${consistencyCard(ctx, 38)}
      <section class="card c4 legend-card"><h2>How it works</h2><p class="muted">Every habit is a stone on the dial on Today. Finish it and the stone lights up. Count habits fill up as you tap. Habits with a unit in minutes get a timer.</p><p class="muted">Each habit done is worth 10 XP for your forest.</p></section>
      ${habits.map((h) => {
        const streak = d.habitStreak(h);
        return `<section class="card habit-card c4">
          <header class="card-head"><div class="row-gap"><span class="hc-gem">${gem(d.habitFlower(h), d.habitColor(h), true, 26)}</span><div><h3>${esc(h.title)}</h3><p class="sub">${streak ? `${streak}-day streak` : 'No streak yet'}</p></div></div>
            <div class="row-gap">${chip(h.owner, ctx.names)}<button class="icon-btn round" data-action="editHabit" data-id="${h.id}" aria-label="Edit">${icon('more', 16)}</button></div></header>
          ${week(h, ctx)}
          ${grid(h, ctx)}
        </section>`;
      }).join('')}
    </div>`;
  },
  actions: { ...commonActions, habitTimer: (el, ctx) => habitTimer(ctx.data.habits.find((h) => h.id === Number(el.dataset.id)), ctx) },
};
