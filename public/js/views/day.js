// Day wrapped: one past day as a short story. Pick a day, or search for the day when something happened.
import { PEOPLE, isPerson } from '../who.js';
import { esc, today, addDays, addMonths, daysBetween, parse, isoDow, monthStart, weekStart, daysInMonth, MONTHS, DOW, fmtMonth, money, visible, chip } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, openAttrs } from '../shared.js';
import { gem } from '../gem.js';
import { MOODS } from '../widgets.js';
import { energyStep } from '../daily.js';
import { daysOf, personDay, habitsDay, leftOpen, headline, findDays, PARTS, partOf } from '../wrapped.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const long = (s) => `${DAYS[isoDow(s) - 1]} ${parse(s).getDate()} ${MONTHS[parse(s).getMonth()]}${s.slice(0, 4) === today().slice(0, 4) ? '' : ` ${s.slice(0, 4)}`}`;
const ago = (s) => { const n = daysBetween(s, today()); return n === 0 ? 'So far today' : n === 1 ? 'Yesterday' : n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} weeks ago` : n < 700 ? `${Math.round(n / 30.4)} months ago` : `${Math.round(n / 365)} years ago`; };
const hours = (h) => `${Math.floor(h)} h${h % 1 ? ` ${Math.round((h % 1) * 60)} min` : ''}`;
const picked = () => { const s = location.hash.split('/')[2] || ''; return /^\d{4}-\d\d-\d\d$/.test(s) && addDays(s, 0) === s && s <= today() ? s : addDays(today(), -1); };
const open = (x) => (x.event ? openAttrs(x.event) : x.act ? `data-action="${x.act}" data-id="${x.id}"` : `data-action="openHref" data-href="${esc(x.href)}"`);

function line(x, ctx) {
  return `<li class="dw-item k-${x.kind}"><span class="dw-ic">${icon(x.icon, 17)}</span><button ${open(x)}><span class="dw-head"><b>${esc(x.title)}</b>${x.time ? `<time>${esc(x.time)}</time>` : ''}</span>${x.detail ? `<small>${esc(x.detail)}</small>` : ''}${x.note ? `<span class="dw-note">${esc(x.note)}</span>` : ''}${x.img ? `<img src="${esc(x.img)}" alt="" loading="lazy">` : ''}</button>${chip(x.owner, ctx.names)}</li>`;
}

function personCard(o, p, ctx, date, span) {
  const facts = !p ? [] : [
    p.mood ? ['Mood', `${MOODS[p.mood - 1][0]} ${MOODS[p.mood - 1][1]}`] : null,
    p.energy != null ? ['Energy', energyStep(p.energy)[1]] : null,
    p.sleep != null ? ['Sleep', hours(p.sleep)] : null,
    p.weight != null ? ['Weight', `${p.weight.toLocaleString(ctx.data.settings.numberLocale)} kg`] : null,
    p.meds && p.taken ? ['Medicine', `${p.taken} of ${p.meds}`] : null,
  ].filter(Boolean);
  return `<section class="card ${span} dw-person"><header class="card-head"><h2>How ${esc(ctx.names[o])} was</h2><button class="btn small ghost" data-action="writeDay" data-owner="${o}" data-date="${date}">${p?.note || p?.good.length ? 'Edit' : 'Write a memory'}</button></header>
    ${facts.length ? `<dl class="dw-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${k === 'Mood' ? v : esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${p?.good.length ? `<h3>Good things</h3><ul class="dw-good">${p.good.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}
    ${p?.note ? `<blockquote>${esc(p.note)}</blockquote>` : ''}
    ${p ? '' : '<p class="muted">Nothing is saved about this day.</p>'}</section>`;
}

function monthCard(ctx, map, date) {
  const first = ctx.state.dwMonth || monthStart(date);
  const who = ctx.person();
  const t = today();
  const last = addDays(first, daysInMonth(first) - 1);
  const cells = [];
  for (let day = weekStart(first); day <= last; day = addDays(day, 1)) {
    if (day < first) { cells.push('<span></span>'); continue; }
    const list = (map.get(day) || []).filter((x) => visible(x, ctx.filter));
    const mood = ctx.d.journal(who, day)?.mood;
    const level = !list.length ? 0 : list.length < 4 ? 1 : list.length < 9 ? 2 : 3;
    const label = `${long(day)}: ${list.length} thing${list.length === 1 ? '' : 's'}${mood ? `, mood ${MOODS[mood - 1][1].toLowerCase()}` : ''}`;
    cells.push(day > t ? `<span class="dw-cell off">${parse(day).getDate()}</span>` : `<a class="dw-cell l${level} ${day === date ? 'on' : ''}" ${day === date ? 'aria-current="date"' : ''} href="#/day/${day}" aria-label="${label}" title="${label}">${parse(day).getDate()}<i>${mood ? MOODS[mood - 1][0] : ''}</i></a>`);
  }
  return `<section class="card c4 dw-month"><header class="card-head"><h2>${fmtMonth(first)}</h2><div class="row-gap"><button class="icon-btn round" data-action="dwMonth" data-n="-1" aria-label="Month before">${icon('chevL', 16)}</button><button class="icon-btn round" data-action="dwMonth" data-n="1" aria-label="Month after" ${addMonths(first, 1) > t ? 'disabled' : ''}>${icon('chevR', 16)}</button></div></header>
    <div class="dw-grid">${DOW.map((x) => `<small>${x[0]}</small>`).join('')}${cells.join('')}</div><p class="muted small">A brighter day has more in it. The face is the mood of ${esc(ctx.names[who])}.</p></section>`;
}

function results(ctx, q) {
  if (!q.trim()) return '';
  const found = findDays(daysOf(ctx.data, ctx.d, ctx.shows), q, ctx.filter);
  if (!found.length) return `<p class="muted">Nothing found for “${esc(q.trim())}”.</p>`;
  return `<p class="muted small">${found.length} day${found.length === 1 ? '' : 's'}${found.length > 30 ? ', the newest 30' : ''}</p><ul class="dw-found">${found.slice(0, 30).map(({ date, hits }) => `<li><a href="#/day/${date}"><b>${esc(long(date))}</b><span>${esc([...new Set(hits.map((x) => x.title))].slice(0, 3).join(', '))}</span></a></li>`).join('')}</ul>`;
}

export default {
  render(ctx) {
    const { data, d } = ctx;
    const f = ctx.filter;
    const date = picked();
    const map = daysOf(data, d, ctx.shows);
    const all = (map.get(date) || []).filter((x) => visible(x, f));
    const items = all.filter((x) => !x.quiet);
    const people = (isPerson(f) ? [f] : PEOPLE).map((o) => [o, personDay(data, d, o, date)]);
    const habits = ctx.shows('habits') ? habitsDay(data, d, date, f) : [];
    const met = habits.filter((x) => x.met).length;
    const left = leftOpen(data, d, date, f);
    const spent = items.reduce((a, x) => a + (x.out || 0), 0);
    const isToday = date === today();
    const next = addDays(date, 1);
    const count = (...k) => items.filter((x) => k.includes(x.kind)).length;
    const stats = [
      [count('task', 'chore'), 'done', count('task', 'chore')],
      [`${met}<small>/${habits.length}</small>`, 'habits', met],
      [count('event', 'trip', 'plan'), count('event', 'trip', 'plan') === 1 ? 'event' : 'events', count('event', 'trip', 'plan')],
      [count('workout'), count('workout') === 1 ? 'workout' : 'workouts', count('workout')],
      [money(spent), 'spent', spent],
    ].filter((x) => x[2]);
    const empty = !all.length;
    const story = headline(items, people, ctx.names);
    const q = ctx.state.dwQuery || '';

    return `<section class="dw-hero"><div class="dw-nav"><a class="icon-btn round" href="#/day/${addDays(date, -1)}" aria-label="Day before">${icon('chevL', 18)}</a>
        <label class="dw-pick"><input type="date" value="${date}" max="${today()}" data-change="dwPick" aria-label="Choose a day"><span>${icon('calendar', 15)} Choose a day</span></label>
        ${isToday ? `<span class="icon-btn round is-off" aria-hidden="true">${icon('chevR', 18)}</span>` : `<a class="icon-btn round" href="#/day/${next}" aria-label="Day after">${icon('chevR', 18)}</a>`}</div>
      <p class="eyebrow">Day wrapped · ${ago(date)}</p><h1>${esc(long(date))}</h1>
      <p class="dw-story">${empty ? 'Nothing is saved for this day.' : esc(story) || 'A quiet day.'}</p>
      ${stats.length ? `<ul class="dw-stats">${stats.map(([v, l], i) => `<li style="--i:${i}"><b>${v}</b><span>${l}</span></li>`).join('')}</ul>` : ''}</section>
    <div class="bento">
      <section class="card c8 dw-day"><header class="card-head"><h2>What happened</h2></header>
        ${items.length ? PARTS.map(([k, label]) => { const list = items.filter((x) => partOf(x) === k); return list.length ? `<h3>${items.every((x) => partOf(x) === 'any') ? 'That day' : label}</h3><ul class="dw-list">${list.map((x) => line(x, ctx)).join('')}</ul>` : ''; }).join('')
          : '<p class="muted">No tasks, events or other things are saved for this day.</p>'}
        ${left.length ? `<details class="dw-left"><summary>${left.length} thing${left.length === 1 ? '' : 's'} stayed open</summary><ul>${left.map((t) => `<li><button data-action="editTask" data-id="${t.id}">${esc(t.title)}</button></li>`).join('')}</ul></details>` : ''}</section>
      ${monthCard(ctx, map, date)}
      ${people.map(([o, p]) => personCard(o, p, ctx, date, people.length === 1 ? 'c12' : 'c6')).join('')}
      ${habits.length ? `<section class="card c12"><header class="card-head"><div><h2>Habits</h2><p class="sub">${met} of ${habits.length} done</p></div></header><ul class="dw-habits">${habits.map(({ h, value, met: ok }) => `<li class="${ok ? '' : 'is-off'}">${gem(d.habitFlower(h), d.habitColor(h), ok, 26)}<span>${esc(h.title)}${h.kind === 'count' ? `<small>${+value} of ${+(h.target || 1)} ${esc(h.unit || '')}</small>` : ''}</span></li>`).join('')}</ul></section>` : ''}
      <section class="card c12 dw-search"><header class="card-head"><div><h2>When was that?</h2><p class="sub">Search all your days by a word, for example a name, a dish or a task</p></div></header>
        <label class="dw-box">${icon('search', 18)}<input type="search" value="${esc(q)}" placeholder="What are you looking for?" aria-label="Search all days" autocomplete="off"></label><div class="dw-results" aria-live="polite">${results(ctx, q)}</div></section>
    </div>`;
  },
  mount(root, ctx) {
    root.querySelector('.dw-box input').addEventListener('input', (e) => { ctx.state.dwQuery = e.target.value; root.querySelector('.dw-results').innerHTML = results(ctx, e.target.value); });
    if (!location.hash.split('/')[2]) ctx.state.dwMonth = null;
  },
  actions: {
    ...commonActions,
    dwPick(el, ctx) { if (el.value) { ctx.state.dwMonth = null; location.hash = `#/day/${el.value > today() ? today() : el.value}`; } },
    dwMonth(el, ctx) { ctx.state.dwMonth = addMonths(ctx.state.dwMonth || monthStart(picked()), Number(el.dataset.n)); ctx.render(); },
    writeDay(el, ctx) { ctx.state.person = el.dataset.owner; ctx.state.journalDate = el.dataset.date; ctx.state.keepOnce = true; location.hash = '#/journal'; },
  },
};
