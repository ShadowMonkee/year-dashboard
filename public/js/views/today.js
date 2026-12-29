// Today: the year dial, then everything for today in a bento grid.
import { isPerson, everyName } from '../who.js';
import { quickSpend } from '../spend.js';
import { monthInfo } from '../budget.js';
import { salaryForm } from '../forms.js';
import { esc, today, addDays, parse, MONTHS, isoDow, visible, money0, bar, chip, expandEvents, daysBetween, fmtRelative, pct } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, thoughtOfDay, fx, openAttrs } from '../shared.js';
import { yearDial } from '../dial.js';
import { habitsCard, waterCard, mountWater, sleepCard, mountSleep, forestCard, ringsCard, dayCard, countdownCard, consistencyCard, shelfCard, mountShelf, visionCard, setMood, habitTimer, tonightCard, homeCard, peopleAlerts } from '../widgets.js';
import { checkCard, checkActions } from '../check.js';
import { eventForm } from '../forms.js';
import { nextMoveCard, planActions } from '../plan.js';
import { activeActions, routineCard, moveCard, challengeCard } from '../active.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function greeting(ctx) {
  const h = new Date().getHours();
  const part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const f = ctx.filter;
  const who = isPerson(f) ? ctx.names[f] : f === 'us' ? everyName(ctx.names) : ctx.names[ctx.user];
  return `${part}, ${who}`;
}

function yearPill(year) {
  const t = today();
  const start = `${year}-01-01`;
  const end = `${year}-12-31`;
  if (t < start) { const n = daysBetween(t, start); return `${n} day${n === 1 ? '' : 's'} to ${year}`; }
  if (t > end) return `${year} complete`;
  return `Day ${daysBetween(start, t) + 1} of ${daysBetween(start, end) + 1}`;
}

const quote = (span) => `<section class="card quote ${span}"><p class="eyebrow">Thought of the day</p><blockquote>${esc(thoughtOfDay())}</blockquote></section>`;

// The one number until the next salary, also on Today.
function moneyNow(data) {
  const i = monthInfo(data);
  return `<a class="td-free" href="#/money">${i.free == null ? '<span>Set up your money plan</span>' : `<b class="${i.free < 0 ? 'neg' : ''}">${money0(Math.abs(i.free))}</b><span>${i.free < 0 ? 'missing' : 'free to spend'} until ${parse(i.end).getDate()} ${MONTHS[parse(i.end).getMonth()]}</span>`}</a>
    ${i.ask && !(i.early && i.plan.incomes.length === 0) ? `<button class="btn small" data-action="salaryIn" data-month="${i.ask}">${i.early ? 'Salary is already in' : 'Salary is in'}</button>` : ''}`;
}

export default {
  render(ctx) {
    const { data, d } = ctx;
    const f = ctx.filter;
    const s = data.settings;
    const t = today();
    const dt = parse(t);
    const habits = d.habitsOn(t, f);
    const bloomed = habits.filter((h) => d.habitMet(h, t)).length;
    const stones = habits.map((h) => ({
      title: esc(h.title), met: d.habitMet(h, t),
      color: d.habitColor(h), cut: d.habitFlower(h), isNew: fx.bloomed.has(h.id),
    }));
    const streak = d.dayStreak(f);
    const lv = d.level(f);
    const water = habits.filter((h) => h.display === 'water').slice(0, 2);
    const tiles = habits;
    const funds = data.funds.filter((x) => !x.archived && visible(x, f));
    const upcoming = expandEvents(d.events(f), addDays(t, 1), addDays(t, 14)).slice(0, 6);
    const empty = !data.goals.length && !data.tasks.length && !data.habits.length;

    const onboarding = empty ? `
      <section class="card onboarding c12">
                <h2>Begin your ${s.year}.</h2>
        <ol class="steps">
          <li><b>Add 3 to 6 habits.</b> Each one becomes a stone on your dial. It lights up when you do it. <button class="link" data-action="addHabit">Add a habit</button></li>
          <li><b>Add a few goals for the year.</b> One per life area is plenty. <button class="link" data-action="addGoal">Add a goal</button></li>
          <li><b>Break goals into small tasks</b>, and add appointments to the <a class="link" href="#/calendar">calendar</a></li>
          ${ctx.shows('money') ? '<li><b>Set up money:</b> savings goals and a monthly budget. <a class="link" href="#/money">Open Money</a></li>' : ''}
          <li><b>Each evening:</b> two minutes in the <a class="link" href="#/journal">journal</a></li>
        </ol>
      </section>` : '';

    const top = `
    <section class="hero">
      ${yearDial(stones)}
      <div class="hero-text">
        <h1>${esc(greeting(ctx))}</h1>
        <p>${DAYS[isoDow(t) - 1]} ${dt.getDate()} ${MONTHS[dt.getMonth()]}. ${habits.length ? `${bloomed} of ${habits.length} habits done.` : 'Add a habit to set your first stone.'}</p>
      </div>
      <div class="hero-pills">
        <span class="pill" title="Days in a row with at least one habit done">${icon('flame', 13)} ${streak} day${streak === 1 ? '' : 's'}</span>
        <span class="pill" title="${lv.xp} XP in total">${icon('star', 13)} Level ${lv.level}</span>
        <span class="pill">${icon('calendar', 13)} ${yearPill(s.year)}</span>
        ${ctx.shows('day') ? `<a class="pill" href="#/day/${addDays(t, -1)}">${icon('history', 13)} See yesterday</a>` : ''}
      </div>
    </section>`;

    const cards = `
      ${onboarding}
      ${checkCard(ctx)}
      ${habitsCard(ctx, tiles)}
      ${water.length ? water.map((h) => waterCard(h, ctx)).join('') : sleepCard(ctx)}

      ${nextMoveCard(ctx)}
      ${dayCard(ctx)}
      ${ctx.shows('household') ? homeCard(ctx) : ''}
      ${ctx.shows('routines') ? routineCard(ctx) : ''}
      ${ctx.shows('workouts') ? moveCard(ctx) : ''}
      ${ctx.shows('challenges') ? challengeCard(ctx) : ''}

      ${water.length ? sleepCard(ctx) : ''}
      ${ringsCard(ctx)}

      ${forestCard(ctx)}
      ${consistencyCard(ctx)}

      ${ctx.shows('library') ? shelfCard(ctx) : ''}
      ${countdownCard(ctx)}

      <section class="card c4">
        <header class="card-head"><div><h2>Coming up</h2><p class="sub">Next two weeks</p></div><a class="link" href="#/calendar">Calendar</a></header>
        ${upcoming.length ? `<ul class="agenda">${upcoming.map((e) => `<li><button class="agenda-item" ${openAttrs(e)}><span class="agenda-when">${esc(fmtRelative(e.on))}${e.start_time ? ` · ${esc(e.start_time)}` : ''}</span><span class="agenda-title"><i class="cat cat-${esc(e.category)}"></i>${esc(e.title)}</span></button>${chip(e.owner, ctx.names)}</li>`).join('')}</ul>`
          : `<p class="muted">Nothing planned yet.</p>`}
        ${ctx.shows('people') ? peopleAlerts(ctx) : ''}
      </section>
      ${ctx.shows('money') ? `<section class="card c4 td-money">
        <header class="card-head"><div><h2>Money</h2></div><button class="btn small" data-action="logSpend">Log spending</button></header>
        ${moneyNow(data)}
        ${funds.length ? `<ul class="funds-mini">${funds.slice(0, 4).map((x) => {
          const sv = d.fundSaved(x.id);
          return `<li><div class="row-between"><span>${esc(x.name)}</span><span class="num">${money0(sv)} <small>/ ${money0(x.target)}</small></span></div>${bar(x.target ? sv / x.target : 0, 'thin')}</li>`;
        }).join('')}</ul>` : ''}
      </section>` : ''}

      ${ctx.shows('vision') ? visionCard(ctx) : ''}
      ${ctx.shows('meals') ? tonightCard(ctx) : ''}`;
    // The grid has 12 columns. The quote takes what is left of the last row.
    const spans = [...cards.matchAll(/class="card [^"]*\bc(\d+)\b/g)].map((m) => Number(m[1]));
    const used = spans.reduce((a, n) => a + n, 0);
    const half = spans.filter((n) => n === 4).length % 2 ? 'half' : 'whole'; // on tablets a c4 card takes half a row
    return `${top}<div class="bento">${cards}${quote(`c${12 - (used % 12)} ${half}`)}</div>`;
  },
  mount(root, ctx) {
    mountWater(root);
    mountSleep(root, ctx);
    mountShelf(root);
    root.querySelector('.pl-rest')?.addEventListener('toggle', (e) => { ctx.state.restOpen = e.target.open; });
    // A new stone flashes once.
    if (fx.bloomed.size) setTimeout(() => fx.bloomed.clear(), 1200);
  },
  actions: {
    logSpend: (el, ctx) => quickSpend(ctx),
    salaryIn: (el, ctx) => salaryForm(ctx, el.dataset.month),
    ...commonActions,
    ...activeActions,
    ...planActions,
    setMood,
    ...checkActions,
    setPerson(el, ctx) { ctx.state.person = el.value; ctx.render(); },
    habitTimer: (el, ctx) => habitTimer(ctx.data.habits.find((h) => h.id === Number(el.dataset.id)), ctx),
    addCountdown: (el, ctx) => eventForm(ctx, null, { category: 'travel', countdown: true }),
  },
};
