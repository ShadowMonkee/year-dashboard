// Calendar: month and week views of events, dated tasks and deadlines.
import { OWNERS, together } from '../who.js';
import { api, esc, today, addDays, addMonths, weekStart, monthStart, daysInMonth, parse, DOW, MONTHS, fmtMonth, fmtDate, visible, chip, expandEvents, taskOccursOn, isRecurring, toast } from '../lib.js';
import { commonActions, taskRow, openAttrs } from '../shared.js';

// Everything that happens on each day in [from, to].
function itemsByDay(ctx, from, to, { recurringTasks }) {
  const { data, d } = ctx;
  const f = ctx.filter;
  const map = new Map();
  const add = (date, item) => { if (!map.has(date)) map.set(date, []); map.get(date).push(item); };

  for (const e of expandEvents(d.events(f), from, to, { eachDay: true })) add(e.on, { type: 'event', e, sort: e.start_time || '00:00' });

  for (const t of data.tasks.filter((t) => visible(t, f))) {
    if (!isRecurring(t)) {
      if (t.due_date && t.due_date >= from && t.due_date <= to) add(t.due_date, { type: 'task', t, sort: t.time || '99' });
    } else if (recurringTasks) {
      for (let day = from; day <= to; day = addDays(day, 1)) if (taskOccursOn(t, day)) add(day, { type: 'task', t, sort: t.time || '99' });
    }
  }
  for (const g of d.goalsForYear(f)) if (g.due_date && g.due_date >= from && g.due_date <= to) add(g.due_date, { type: 'deadline', title: `Goal: ${g.title}`, owner: g.owner, sort: '00' });
  for (const fu of data.funds.filter((x) => !x.archived && visible(x, f))) if (fu.deadline && fu.deadline >= from && fu.deadline <= to) add(fu.deadline, { type: 'deadline', title: `Savings: ${fu.name}`, owner: fu.owner, sort: '00' });

  if (ctx.shows('household')) {
    for (const c of d.chores(f)) if (c.kind === 'upkeep' && c.next_due >= from && c.next_due <= to) add(c.next_due, { type: 'deadline', title: `Home: ${c.title}`, owner: d.turn(c), sort: '00', act: 'editChore', id: c.id });
    for (const r of d.records(f)) if (r.expires_on && r.expires_on >= from && r.expires_on <= to) add(r.expires_on, { type: 'deadline', title: `Ends: ${r.title}`, owner: r.owner, sort: '00', act: 'editRecord', id: r.id });
  }

  for (const list of map.values()) list.sort((a, b) => a.sort.localeCompare(b.sort));
  return map;
}

function pill(item, ctx, date) {
  if (item.type === 'event') {
    const e = item.e;
    return `<button class="pill own-${esc(e.owner)} cat-${esc(e.category)}" ${openAttrs(e)} title="${esc(e.title)}">${e.start_time ? `<b>${esc(e.start_time)}</b> ` : ''}${esc(e.title)}</button>`;
  }
  if (item.type === 'task') {
    const t = item.t;
    const done = ctx.d.isDone(t, date);
    return `<button class="pill task-pill own-${esc(t.owner)} ${done ? 'done' : ''}" data-action="editTask" data-id="${t.id}" title="${esc(t.title)}">${done ? '☑' : '☐'} ${esc(t.title)}</button>`;
  }
  if (item.act) return `<button class="pill deadline own-${esc(item.owner)}" data-action="${item.act}" data-id="${item.id}" title="${esc(item.title)}">⚑ ${esc(item.title)}</button>`;
  return `<span class="pill deadline own-${esc(item.owner)}" title="${esc(item.title)}">⚑ ${esc(item.title)}</span>`;
}

function monthView(ctx, anchor) {
  const first = monthStart(anchor);
  const gridStart = weekStart(first);
  const last = addDays(first, daysInMonth(first) - 1);
  const gridEnd = addDays(weekStart(last), 6);
  const items = itemsByDay(ctx, gridStart, gridEnd, { recurringTasks: false });
  const t = today();
  const sel = ctx.state.calSelected && ctx.state.calSelected >= gridStart && ctx.state.calSelected <= gridEnd ? ctx.state.calSelected : (t >= gridStart && t <= gridEnd ? t : first);
  const selList = items.get(sel) || [];
  let cells = '';
  for (let day = gridStart; day <= gridEnd; day = addDays(day, 1)) {
    const list = items.get(day) || [];
    const out = day.slice(0, 7) !== first.slice(0, 7);
    cells += `<div class="day ${out ? 'out' : ''} ${day === t ? 'is-today' : ''} ${day === sel ? 'is-selected' : ''}" data-action="dayClick" data-date="${day}" role="gridcell" aria-label="${fmtDate(day)}">
      ${day <= t && ctx.shows('day') ? `<a class="day-num" href="#/day/${day}" title="See this day" aria-label="See ${fmtDate(day)}">${parse(day).getDate()}</a>` : `<span class="day-num">${parse(day).getDate()}</span>`}
      <div class="day-items">${list.slice(0, 3).map((i) => pill(i, ctx, day)).join('')}${list.length > 3 ? `<button class="more-link" data-action="openWeek" data-date="${day}">+${list.length - 3} more</button>` : ''}</div>
    </div>`;
  }
  return `<div class="month" role="grid">
    <div class="dow-row">${DOW.map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="month-grid">${cells}</div></div>
    <section class="card day-panel">
      <header class="card-head"><h3>${esc(fmtDate(sel))}</h3><div class="row-gap">${sel <= t && ctx.shows('day') ? `<a class="btn small" href="#/day/${sel}">See this day</a>` : ''}<button class="btn small" data-action="addEvent" data-date="${sel}">+ Event</button></div></header>
      ${selList.length ? `<div class="day-panel-items">${selList.map((i) => pill(i, ctx, sel)).join('')}</div>` : '<p class="muted small">Nothing planned.</p>'}
    </section>`;
}

function weekView(ctx, anchor) {
  const ws = weekStart(anchor);
  const we = addDays(ws, 6);
  const items = itemsByDay(ctx, ws, we, { recurringTasks: true });
  const t = today();
  return `<div class="week">${DOW.map((label, i) => {
    const day = addDays(ws, i);
    const list = items.get(day) || [];
    const events = list.filter((x) => x.type !== 'task');
    const tasks = list.filter((x) => x.type === 'task');
    return `<section class="week-day ${day === t ? 'is-today' : ''}">
      <header><span class="wd-name">${label}</span><span class="wd-date">${parse(day).getDate()} ${MONTHS[parse(day).getMonth()].slice(0, 3)}</span>
        <button class="icon-btn small" data-action="addEvent" data-date="${day}" aria-label="Add event on ${fmtDate(day)}">+</button></header>
      <div class="wd-events">${events.map((x) => pill(x, ctx, day)).join('') || '<span class="muted small">—</span>'}</div>
      ${tasks.length ? `<ul class="tasks compact">${tasks.map((x) => taskRow(x.t, day, ctx)).join('')}</ul>` : ''}
    </section>`;
  }).join('')}</div>`;
}

export default {
  render(ctx) {
    const st = ctx.state;
    st.calMode ||= 'month';
    st.calAnchor ||= today();
    const a = st.calAnchor;
    const title = st.calMode === 'month' ? fmtMonth(a) : `${fmtDate(weekStart(a))} – ${fmtDate(addDays(weekStart(a), 6))}`;
    return `<header class="page-head cal-head">
      <div><p class="eyebrow">${together() ? 'Shared calendar' : 'Calendar'}</p><h1>${esc(title)}</h1></div>
      <div class="page-actions">
        <div class="seg" role="radiogroup" aria-label="View">
          <label class="seg-opt"><input type="radio" name="calMode" value="month" data-change="setMode" ${st.calMode === 'month' ? 'checked' : ''}><span>Month</span></label>
          <label class="seg-opt"><input type="radio" name="calMode" value="week" data-change="setMode" ${st.calMode === 'week' ? 'checked' : ''}><span>Week</span></label>
        </div>
        <div class="btn-group">
          <button class="btn ghost" data-action="prev" aria-label="Previous">‹</button>
          <button class="btn ghost" data-action="goToday">Today</button>
          <button class="btn ghost" data-action="next" aria-label="Next">›</button>
        </div>
        <button class="btn primary" data-action="addEvent" data-date="${st.calMode === 'month' && a.slice(0, 7) !== today().slice(0, 7) ? monthStart(a) : today()}">+ Event</button>
      </div>
    </header>
    <div class="legend">${together() ? OWNERS.map((o) => `<span class="lg own-${o}">${esc(ctx.names[o])}</span>`).join('') : ''}<span class="muted small">Tap a day to add an event. ☐ = task, ⚑ = deadline.</span></div>
    ${st.calMode === 'month' ? monthView(ctx, a) : weekView(ctx, a)}
    <section class="card export">
      <div><h3>Put it on your phones</h3>
      <p class="muted">Download the file and open it, or subscribe so new events appear by themselves while your phone is on home Wi-Fi.</p></div>
      <div class="row-gap wrap">
        <a class="btn" href="/calendar.ics" download="year-dashboard.ics">Download .ics</a>
        <button class="btn ghost" data-action="copyFeed">Copy subscribe link</button>
      </div>
    </section>`;
  },
  actions: {
    ...commonActions,
    setMode(el, ctx) { ctx.state.calMode = el.value; ctx.render(); },
    prev(el, ctx) { const s = ctx.state; s.calAnchor = s.calMode === 'month' ? addMonths(s.calAnchor, -1) : addDays(s.calAnchor, -7); ctx.render(); },
    next(el, ctx) { const s = ctx.state; s.calAnchor = s.calMode === 'month' ? addMonths(s.calAnchor, 1) : addDays(s.calAnchor, 7); ctx.render(); },
    goToday(el, ctx) { ctx.state.calAnchor = today(); ctx.render(); },
    // Phones: tap selects the day and lists it below. Larger screens: tap adds an event.
    dayClick(el, ctx) {
      if (matchMedia('(max-width: 720px)').matches) { ctx.state.calSelected = el.dataset.date; ctx.render(); }
      else commonActions.addEvent(el, ctx);
    },
    openWeek(el, ctx, e) { e.stopPropagation(); ctx.state.calMode = 'week'; ctx.state.calAnchor = el.dataset.date; ctx.render(); },
    async copyFeed() {
      const { feedKey } = await api.authStatus();
      const url = `webcal://${location.host}/calendar.ics?key=${feedKey}`;
      try { await navigator.clipboard.writeText(url); toast('Link copied. On iPhone: Settings › Calendar › Accounts › Add Subscribed Calendar.'); }
      catch { prompt('Copy this link:', url); }
    },
  },
};
