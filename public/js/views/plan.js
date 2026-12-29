// Plan: the three of today, the week with a load per day, and tasks that wait for a day.
import { PEOPLE, together } from '../who.js';
import { api, esc, today, addDays, weekStart, isoDow, parse, DOW, fmtShort, fmtRelative, chip, visible, toast, isRecurring } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, openAttrs } from '../shared.js';
import { activeActions } from '../active.js';
import { planActions, threeToday, closeDay, planDay, planWeek, weekGoal } from '../plan.js';
import { noDay, weekDays, eventsOn, span, GUESS, dayLoad } from '../planning.js';
import { lighthouseScene } from '../dusk.js';

const card = (t, ctx) => `<button class="pl-task own-${esc(t.owner)}" data-action="moveTask" data-id="${t.id}"><span>${esc(t.title)}</span>${t.minutes ? `<small>${span(t.minutes)}</small>` : ''}</button>`;

function week(ctx, start) {
  const { d } = ctx;
  const f = ctx.filter;
  const t = today();
  const days = weekDays(start).map((date) => {
    const tasks = d.tasksOn(date, f).filter((x) => (isRecurring(x) || x.due_date === date) && !d.isDone(x, date));
    const events = eventsOn(d, f, date);
    const chores = d.hidden.includes('household') ? [] : d.chores(f).filter((c) => c.next_due === date);
    const minutes = [...tasks, ...chores].reduce((a, x) => a + (x.minutes ?? GUESS), 0);
    const full = date < t ? [] : PEOPLE.filter((o) => f === 'all' || f === 'us' || f === o).map((o) => dayLoad(ctx.data, d, o, date)).filter((x) => x.full);
    return { date, tasks, chores, events, minutes, full };
  });
  const most = Math.max(120, ...days.map((x) => x.minutes));
  return `<div class="pl-week">${days.map(({ date, tasks, chores, events, minutes, full }) => `<section class="pl-col ${date === t ? 'is-today' : ''} ${date < t ? 'is-past' : ''}">
    <header><b>${DOW[isoDow(date) - 1]}</b><span>${parse(date).getDate()}.${parse(date).getMonth() + 1}.</span><small>${minutes ? span(minutes) : ''}</small></header>
    <div class="pl-bar" role="img" aria-label="${minutes ? `About ${span(minutes)} of tasks` : 'No tasks'}"><i style="width:${Math.round((minutes / most) * 100)}%"></i></div>
    ${full.map((x) => `<p class="pl-full">Too full for ${esc(ctx.names[x.owner])}: ${span(x.minutes)}, and ${span(x.limit)} free</p>`).join('')}
    ${events.map((e) => `<button class="pl-event" ${openAttrs(e)}><i class="cat cat-${esc(e.category)}"></i>${e.start_time ? `${esc(e.start_time)} ` : ''}${esc(e.title)}</button>`).join('')}
    ${tasks.map((x) => (isRecurring(x) ? `<button class="pl-task is-fixed" data-action="editTask" data-id="${x.id}"><span>${esc(x.title)}</span>${x.minutes ? `<small>${span(x.minutes)}</small>` : ''}</button>` : card(x, ctx))).join('')}
    ${chores.map((c) => `<button class="pl-task is-fixed" data-action="editChore" data-id="${c.id}"><span>${esc(c.title)}</span><small>${c.minutes ? `${span(c.minutes)}, ` : ''}chore</small></button>`).join('')}
    ${date >= t ? `<button class="pl-plus" data-action="addTask" data-date="${date}" aria-label="Add a task on ${fmtShort(date)}">${icon('plus', 14)}</button>` : ''}
  </section>`).join('')}</div>`;
}

export default {
  render(ctx) {
    const { data, d } = ctx;
    const t = today();
    const three = threeToday(ctx);
    const wait = noDay(data, d, ctx.filter, visible);
    // On Sunday the next week is the interesting one.
    const start = ctx.state.planWeek || weekStart(isoDow(t) === 7 ? addDays(t, 1) : t);
    const now = weekStart(t);
    const label = start === now ? 'This week' : start === addDays(now, 7) ? 'Next week' : `Week of ${fmtShort(start)}`;
    const plan = d.weekPlan(start);
    const total = three.rows.length;
    const evening = new Date().getHours() >= 18;
    const text = total && three.done === total ? 'The lighthouse is on. The rest is a bonus.' : total ? `${three.done} of ${total} lamps lit for ${esc(ctx.names[three.who])}.` : 'Pick up to three things that matter. Each one is a lamp.';
    const group = (title, list, note) => (list.length ? `<div class="pl-group"><h3>${title} <small>${list.length}</small></h3>${note ? `<p class="muted">${note}</p>` : ''}<div class="pl-loose">${list.map((x) => card(x, ctx)).join('')}</div></div>` : '');
    const dropped = data.dropped.filter((x) => visible(x, ctx.filter)).slice(-20).reverse();
    return `<section class="dusk pier">${lighthouseScene(three.done, total)}<div class="dusk-text"><h1>Plan</h1><p>${text}</p><div class="dusk-actions"><button class="btn primary" data-action="whatNow">${icon('sparkle', 15)} What now?</button>
        ${evening ? `<button class="btn glassy" data-action="closeDay">${icon('moon', 15)} Close the day</button>` : `<button class="btn glassy" data-action="planDay">${icon('star', 15)} ${total ? 'Change the three' : 'Pick three'}</button>`}</div></div></section>
      ${total ? `<section class="bk-section"><h2>Your three</h2><ul class="tasks card">${three.rows.map((r) => r.html).join('')}</ul></section>` : ''}
      <section class="bk-section"><header class="pl-head"><h2>${label}</h2><div class="btn-group"><button class="icon-btn" data-action="planWeek" data-start="${addDays(start, -7)}" aria-label="Week before">${icon('chevL', 18)}</button><button class="icon-btn" data-action="planWeek" data-start="${addDays(start, 7)}" aria-label="Week after">${icon('chevR', 18)}</button></div></header>
        ${start === now ? weekGoal(ctx) : plan?.goal ? `<p class="wk-next">${together() ? 'Together' : 'Goal'}: <b>${esc(plan.goal)}</b></p>` : ''}
        ${start >= now ? `<button class="btn ${plan?.planned ? '' : 'primary'} wk-open" data-action="planTheWeek" data-start="${start}">${icon('calendar', 15)} ${plan?.planned ? 'Go through the week again' : together() ? 'Plan the week together' : 'Plan the week'}</button>` : ''}
        <p class="muted pl-note">Tap a task to give it another day. A thing without a time counts as ${GUESS} minutes.</p>${week(ctx, start)}</section>
      ${wait.late.length || wait.open.length || wait.someday.length ? `<section class="bk-section"><h2>Waiting for a day</h2><div class="card pl-wait">
        ${group('Late', wait.late, 'Give each one a new day, or let it go.')}${group('No date', wait.open)}${group('Some day', wait.someday, 'Parked. These stay away from Today.')}</div></section>` : ''}
      ${dropped.length ? `<details class="pl-dropped"><summary>Let go (${dropped.length})</summary><ul class="tasks">${dropped.map((x) => `<li class="task"><span class="task-body"><span class="task-title">${esc(x.title)}</span></span>${chip(x.owner, ctx.names)}<button class="btn small ghost" data-action="bringBack" data-id="${x.id}">Bring back</button></li>`).join('')}</ul></details>` : ''}`;
  },
  mount(root, ctx) {
    // The links in the reminders open the right step at once.
    const step = location.hash.split('/')[2];
    if (!step) return;
    history.replaceState(null, '', '#/plan');
    if (document.querySelector('dialog[open]')) return;
    if (step === 'evening') closeDay(ctx);
    if (step === 'morning') planDay(ctx);
    if (step === 'week') planWeek(ctx);
  },
  actions: {
    ...commonActions,
    ...activeActions,
    ...planActions,
    planWeek(el, ctx) { ctx.state.planWeek = el.dataset.start; ctx.render(); },
    async bringBack(el, ctx) {
      const t = ctx.data.dropped.find((x) => x.id === Number(el.dataset.id));
      await api.update('tasks', t.id, { state: t.due_date ? 'open' : 'someday' });
      await ctx.refresh();
      toast(t.due_date ? `Back on ${fmtRelative(t.due_date)}` : 'Back in “Some day”', 'good');
    },
  },
};
