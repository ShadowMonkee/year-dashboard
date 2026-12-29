// Bucket list: wishes for someday. A wish can become a goal, a date or a savings goal, and later a memory.
import { together } from '../who.js';
import { api, esc, today, fmtDate, fmtRelative, daysBetween, chip, choose, empty, pct, bar, money0, isWebLink, toast } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, celebrate } from '../shared.js';
import { goalForm, eventForm, fundForm, bucketDoneForm, tripForm, SIZES } from '../forms.js';
import { polaroid } from '../widgets.js';
import { lanternScene } from '../dusk.js';

const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const byId = (list, id) => list.find((x) => x.id === Number(id));
const sizeLabel = (k) => SIZES.find(([s]) => s === k)?.[1] || '';
const bySize = (ctx) => (b) => !ctx.state.bucketSize || b.size === ctx.state.bucketSize;
const eventOf = (b, ctx) => (b.event_id ? byId(ctx.data.events, b.event_id) : null);
const dayOf = (b, ctx) => eventOf(b, ctx)?.date || (b.trip_id && ctx.d.trip(b.trip_id)?.start_date) || '9999';
const isPast = (ev) => ev && (!ev.recurrence || ev.recurrence === 'none') && ev.date < today();

function hero(ctx, open, doneCount) {
  const pick = byId(open, ctx.state.bucketPick);
  return `<section class="dusk lanterns">${lanternScene(open, doneCount)}
    <div class="dusk-text"><h1>${pick ? esc(pick.title) : together() ? 'Someday, together' : 'Someday'}</h1>
      <p>${pick ? `${sizeLabel(pick.size)}${pick.cost ? `, about ${money0(pick.cost)}` : ''}. How about this one?` : open.length ? `${open.length} wish${open.length === 1 ? '' : 'es'} in the air${doneCount ? `, ${doneCount} came true` : ''}.` : 'Every wish is a lantern. When it comes true, it becomes a star.'}</p>
      <div class="dusk-actions">${pick ? `<button class="btn primary" data-action="planWish" data-id="${pick.id}">Make a plan</button><button class="btn glassy" data-action="pickWish">Another one</button>`
        : `<button class="btn primary" data-action="addBucket">${icon('plus', 15)} Add a wish</button>${open.length > 1 ? `<button class="btn glassy" data-action="pickWish">${icon('sparkle', 15)} Pick one for us</button>` : ''}`}</div></div></section>`;
}

function planLines(b, ctx) {
  const out = [];
  const ev = eventOf(b, ctx);
  if (ev) {
    const n = daysBetween(today(), ev.date);
    out.push(`<button class="bk-line" data-action="editEvent" data-id="${ev.id}">${icon('calendar', 15)}<span>${fmtDate(ev.date)}</span><small>${n > 0 ? `in ${n} day${n === 1 ? '' : 's'}` : esc(fmtRelative(ev.date))}</small></button>`);
  }
  const trip = b.trip_id ? ctx.d.trip(b.trip_id) : null;
  if (trip) out.push(`<a class="bk-line" href="#/travel/${trip.id}">${icon('plane', 15)}<span>${esc(trip.title)}</span><small>${trip.start_date ? fmtDate(trip.start_date) : 'no dates yet'}</small></a>`);
  const goal = b.goal_id ? ctx.d.goal(b.goal_id) : null;
  if (goal) out.push(`<button class="bk-line" data-action="editGoal" data-id="${goal.id}">${icon('target', 15)}<span>Goal ${goal.year || ''}</span><small>${pct(ctx.d.goalProgress(goal))}</small></button>`);
  const fund = b.fund_id && ctx.shows('money') ? ctx.d.fund(b.fund_id) : null;
  if (fund) {
    const saved = ctx.d.fundSaved(fund.id);
    out.push(`<a class="bk-line" href="#/money">${icon('wallet', 15)}<span>${money0(saved)} of ${money0(fund.target)}</span><small>${pct(saved / fund.target)}</small></a>${bar(saved / fund.target, 'thin')}`);
  }
  return out.join('');
}

function wishCard(b, ctx) {
  const past = isPast(eventOf(b, ctx)) || (b.trip_id && ctx.d.tripState(ctx.d.trip(b.trip_id)) === 'past');
  const full = b.goal_id && (b.event_id || b.trip_id) && (b.fund_id || !ctx.shows('money'));
  return `<article class="card bk-card ${b.id === ctx.state.bucketPick ? 'is-pick' : ''}">
    <button class="bk-main" data-action="editBucket" data-id="${b.id}"><h3>${esc(b.title)}</h3>${b.notes ? `<p>${esc(b.notes)}</p>` : ''}</button>
    <p class="bk-meta">${[sizeLabel(b.size), b.cost ? `about ${money0(b.cost)}` : ''].filter(Boolean).join(' · ')}${isWebLink(b.link) ? ` · <a class="link" href="${esc(b.link)}" target="_blank" rel="noopener noreferrer">Link</a>` : ''}${b.owner !== 'us' ? chip(b.owner, ctx.names) : ''}</p>
    ${planLines(b, ctx)}
    <footer>${past ? '<span class="bk-ask">Did you do it?</span>' : ''}${full || past ? '' : `<button class="btn small" data-action="planWish" data-id="${b.id}">${b.goal_id || b.event_id || b.fund_id || b.trip_id ? 'Add to plan' : 'Make a plan'}</button>`}<button class="btn small ${past ? 'primary' : 'ghost'}" data-action="doneWish" data-id="${b.id}">${icon('check', 14)} We did it</button></footer>
  </article>`;
}

export default {
  render(ctx) {
    const f = ctx.filter;
    const open = ctx.d.bucket('', f).filter((b) => !b.done_on);
    const done = ctx.d.bucket('done', f).sort((a, b) => b.done_on.localeCompare(a.done_on));
    const planned = ctx.d.bucket('planned', f).filter(bySize(ctx)).sort((a, b) => dayOf(a, ctx).localeCompare(dayOf(b, ctx)));
    const someday = ctx.d.bucket('someday', f).filter(bySize(ctx)).reverse();
    const section = (title, list) => (list.length ? `<section class="bk-section"><h2>${title}</h2><div class="bk-grid">${list.map((b) => wishCard(b, ctx)).join('')}</div></section>` : '');
    const size = ctx.state.bucketSize || '';
    return `${hero(ctx, open, done.length)}
      ${open.length > 1 ? `<div class="gr-chips bk-filter" role="group" aria-label="Time it needs">${[['', 'Any time'], ...SIZES].map(([k, l]) => `<button class="chip-btn ${k === size ? 'on' : ''}" aria-pressed="${k === size}" data-action="bucketSize" data-size="${k}">${l}</button>`).join('')}</div>` : ''}
      ${section('With a plan', planned)}
      ${section('Someday', someday)}
      ${open.length && !planned.length && !someday.length ? '<p class="muted bk-section">No wish of this size yet.</p>' : ''}
      ${!open.length && !done.length ? empty('No wishes yet', 'Big or small, no date needed: a hot-air balloon, a cooking class, breakfast at the sea.', '<button class="btn" data-action="addBucket">Add the first wish</button>') : ''}
      ${done.length ? `<section class="bk-section"><h2>Memories</h2><div class="polaroids wall">${done.map((b, i) => polaroid(b, i, { edit: 'editBucket', note: `${fmtDate(b.done_on)}${b.memory ? ` · ${b.memory}` : ''}` })).join('')}</div></section>` : ''}`;
  },
  actions: {
    ...commonActions,
    bucketSize(el, ctx) { ctx.state.bucketSize = el.dataset.size; ctx.state.bucketPick = null; ctx.render(); },
    async pickWish(el, ctx) {
      if (ctx.busy) return;
      const all = ctx.d.bucket('', ctx.filter).filter((b) => !b.done_on && bySize(ctx)(b));
      const pool = all.length > 1 ? all.filter((b) => b.id !== ctx.state.bucketPick) : all;
      if (!pool.length) { toast('No wish of this size yet.'); return; }
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const lamps = [...document.querySelectorAll('.lanterns .ln')];
      if (!reduce() && lamps.length > 1) {
        ctx.busy = true;
        try {
          for (let i = 0; i < 9; i++) {
            lamps.forEach((l, k) => l.classList.toggle('lit', k === (i * 5 + pick.id) % lamps.length));
            await new Promise((r) => setTimeout(r, 70 + i * 16));
          }
        } finally { ctx.busy = false; }
      }
      ctx.state.bucketPick = pick.id;
      if (location.hash === '#/bucket') ctx.render();
    },
    async planWish(el, ctx) {
      const b = byId(ctx.data.bucket_items, el.dataset.id);
      const year = ctx.data.settings.year;
      const how = await choose('How do you want to start?', [
        !b.trip_id && !b.event_id && ctx.shows('travel') && ['trip', 'Plan a trip', 'Days, bookings, packing and money in one place.'],
        !b.event_id && !b.trip_id && ['event', 'Pick a date', 'It goes on the calendar, with a countdown on Today.'],
        !b.goal_id && ['goal', `Make it a goal for ${year}`, 'Break it into small steps.'],
        !b.fund_id && ctx.shows('money') && ['fund', 'Save up for it', 'Start a savings goal on the Money page.'],
      ].filter(Boolean));
      const link = (col) => (row) => api.update('bucket_items', b.id, { [col]: row.id });
      if (how) ctx.state.bucketPick = null;
      if (how === 'trip') tripForm(ctx, null, { title: b.title, owner: b.owner, notes: b.notes, budget: b.cost, fund_id: b.fund_id }, link('trip_id'));
      if (how === 'event') eventForm(ctx, null, { title: b.title, owner: b.owner, notes: b.notes, category: b.size === 'evening' || b.size === 'day' ? 'event' : 'travel', countdown: true }, link('event_id'));
      if (how === 'goal') goalForm(ctx, null, { title: b.title, owner: b.owner, why: b.notes }, link('goal_id'));
      if (how === 'fund') fundForm(ctx, null, { name: b.title, owner: b.owner, target: b.cost || '' }, link('fund_id'));
    },
    doneWish(el, ctx) {
      bucketDoneForm(ctx, byId(ctx.data.bucket_items, el.dataset.id), () => { ctx.state.bucketPick = null; celebrate('A wish came true. It is a star now.'); });
    },
  },
};
