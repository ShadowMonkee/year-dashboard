// Household: chores with turns, rare upkeep, warranties and documents.
import { PEOPLE, OWNERS, together } from '../who.js';
import { api, esc, today, addDays, visible, chip, fmtRelative, money, toast } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, choreRow, choreDoneRow, recordNote, fx } from '../shared.js';
import { houseScene, WINDOW_COUNT } from '../dusk.js';

// One tap adds these. [title, every, unit, minutes, repeat]
const STARTERS = [
  ['Vacuum', 1, 'week', 30], ['Laundry', 1, 'week', 20], ['Clean the bathroom', 1, 'week', 30], ['Take the bins out', 1, 'week', 5, 'fixed'],
  ['Change the bed sheets', 2, 'week', 15], ['Water the plants', 4, 'day', 10], ['Clean the fridge', 1, 'month', 20],
];
const UPKEEP = [['Boiler service', 1, 'year'], ['Test the smoke alarms', 6, 'month'], ['Descale the kettle', 2, 'month'], ['Car service', 1, 'year']];
const starter = ([title, every, unit, minutes, repeat], kind) => ({ title, every, unit, minutes, repeat: repeat || 'done', kind });
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

const lights = (share) => (share >= 1 ? WINDOW_COUNT : Math.min(WINDOW_COUNT - 1, Math.round(share * WINDOW_COUNT)));

function hero(ctx) {
  const { d } = ctx;
  const due = d.choresDue().length;
  const done = d.choreLogsOn(today()).length;
  const lit = lights(d.homeLight());
  const before = fx.lit == null ? lit : lights(fx.lit);
  const text = !ctx.data.chores.length ? `Add your chores. The app remembers ${together() ? 'whose turn it is' : 'when each one is due'}.`
    : due ? `${due} to do today${done ? `, ${done} done` : ''}. Each one switches a light on.`
      : done ? 'Everything for today is done.' : 'Nothing to do today.';
  return `<section class="dusk">${houseScene(lit, before)}<div class="dusk-text"><h1>${due || !ctx.data.chores.length ? 'Around the house' : 'The house is happy'}</h1><p>${text}</p></div></section>`;
}

function shareCard(ctx) {
  const from = addDays(today(), -29);
  const logs = ctx.data.chore_logs.filter((l) => l.date >= from);
  const n = Object.fromEntries(OWNERS.map((o) => [o, 0]));
  for (const l of logs) n[l.owner]++;
  const total = logs.length;
  const recent = [...logs].filter((l) => visible(l, ctx.filter)).sort((a, b) => b.id - a.id).slice(0, 5);
  const title = (l) => ctx.data.chores.find((c) => c.id === l.chore_id)?.title;
  return `<section class="card c4"><header class="card-head"><div><h2>${together() ? 'Who did what' : 'Done lately'}</h2><p class="sub">Last 30 days</p></div></header>
    ${total ? `${together() ? `<div class="hh-split" aria-hidden="true">${OWNERS.map((o) => (n[o] ? `<span class="own-${o}" style="flex:${n[o]}"></span>` : '')).join('')}</div>
      <ul class="hh-counts">${OWNERS.map((o) => `<li>${chip(o, ctx.names)}<b>${n[o]}</b></li>`).join('')}</ul>` : ''}
      <ul class="hh-recent">${recent.map((l) => `<li><span>${esc(title(l))}</span><small>${esc(fmtRelative(l.date))}${together() ? ` · ${esc(ctx.names[l.owner])}` : ''}</small></li>`).join('')}</ul>`
      : `<p class="muted">Tick a chore, and it is counted here${together() ? ' for the person who did it' : ''}.</p>`}
  </section>`;
}

function starters(ctx, list, kind) {
  const left = list.map((s, i) => [s, i]).filter(([s]) => !ctx.data.chores.some((c) => same(c.title, s[0])));
  if (!left.length) return '';
  return `<div class="gr-chips">${left.map(([s, i]) => `<button class="chip-btn" data-action="addStarter" data-kind="${kind}" data-i="${i}">+ ${esc(s[0])}</button>`).join('')}</div>`;
}

function choresCard(ctx) {
  const t = today();
  const all = ctx.d.chores(ctx.filter).filter((c) => c.kind !== 'upkeep');
  const any = ctx.data.chores.some((c) => c.kind !== 'upkeep');
  const done = ctx.d.choreLogsOn(t, ctx.filter);
  const groups = [['Today', all.filter((c) => c.next_due <= t)], ['Next 7 days', all.filter((c) => c.next_due > t && c.next_due <= addDays(t, 7))], ['Later', all.filter((c) => c.next_due > addDays(t, 7))]];
  return `<section class="card c8"><header class="card-head"><div><h2>Chores</h2><p class="sub">${all.length ? (together() ? 'Tap a name to pass the turn on' : 'Tick one when it is done') : any ? 'None for this person' : 'Start with a few. Tap one to add it.'}</p></div><button class="icon-btn round" data-action="addChore" aria-label="New chore">${icon('plus', 16)}</button></header>
    ${groups.map(([label, list]) => (list.length ? `<h4 class="plain">${label}</h4><ul class="tasks">${list.map((c) => choreRow(c, ctx)).join('')}</ul>` : '')).join('')}
    ${done.length ? `<h4 class="plain">Done today</h4><ul class="tasks">${done.map((l) => choreDoneRow(l, ctx)).join('')}</ul>` : ''}
    ${ctx.data.chores.filter((c) => c.kind !== 'upkeep').length < 4 ? `<div class="${any ? 'mt-s' : ''}">${starters(ctx, STARTERS, 'chore')}</div>` : ''}
  </section>`;
}

function upkeepCard(ctx) {
  const list = ctx.d.chores(ctx.filter).filter((c) => c.kind === 'upkeep');
  return `<section class="card c12"><header class="card-head"><div><h2>Upkeep</h2><p class="sub">Rare jobs that are easy to forget. They also show on the calendar.</p></div><button class="icon-btn round" data-action="addChore" data-kind="upkeep" aria-label="New upkeep job">${icon('plus', 16)}</button></header>
    ${list.length ? `<ul class="tasks hh-cols">${list.map((c) => choreRow(c, ctx)).join('')}</ul>` : ''}
    ${list.length < 3 ? starters(ctx, UPKEEP, 'upkeep') : ''}
  </section>`;
}

function recordsCard(ctx, kind, title, sub, none) {
  const list = ctx.d.records(ctx.filter).filter((r) => r.kind === kind);
  // Things that ended go to the bottom.
  const rank = (r) => (ctx.d.recordState(r) === 'expired' ? 1 : 0);
  list.sort((a, b) => (kind === 'warranty' ? rank(a) - rank(b) : 0));
  return `<section class="card c6"><header class="card-head"><div><h2>${title}</h2><p class="sub">${sub}</p></div><button class="icon-btn round" data-action="addRecord" data-kind="${kind}" aria-label="Add to ${title.toLowerCase()}">${icon('plus', 16)}</button></header>
    ${list.length ? `<ul class="hh-records">${list.map((r) => {
      const state = ctx.d.recordState(r);
      const meta = [r.place, r.shop, r.price ? money(r.price) : ''].filter(Boolean).join(' · ');
      return `<li class="is-${state}"><button data-action="editRecord" data-id="${r.id}"><b>${esc(r.title)}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</button>
        ${r.image ? `<a class="icon-btn small" href="${esc(r.image)}" target="_blank" rel="noopener" aria-label="Open the receipt of ${esc(r.title)}">${icon('image', 16)}</a>` : ''}
        <span class="hh-until">${esc(recordNote(r))}</span>${r.owner !== 'us' ? chip(r.owner, ctx.names) : ''}</li>`;
    }).join('')}</ul>` : `<p class="muted">${none}</p>`}
  </section>`;
}

export default {
  render(ctx) {
    return `${hero(ctx)}
    <div class="bento">
      ${choresCard(ctx)}
      ${shareCard(ctx)}
      ${upkeepCard(ctx)}
      ${recordsCard(ctx, 'warranty', 'Warranties', 'Know before they end', 'Add the washing machine or the laptop, with a photo of the receipt.')}
      ${recordsCard(ctx, 'document', 'Documents', 'Where they are, and when they end', 'Add passports, insurance and contracts. Write where the paper is, not its number.')}
    </div>`;
  },
  mount() { fx.lit = null; },
  actions: {
    ...commonActions,
    async addStarter(el, ctx) {
      const { kind } = el.dataset;
      const s = starter((kind === 'upkeep' ? UPKEEP : STARTERS)[Number(el.dataset.i)], kind);
      // Split the first turns evenly. Upkeep starts next month, because today is rarely the day.
      const turn = PEOPLE[ctx.data.chores.length % PEOPLE.length];
      const next_due = kind === 'upkeep' ? addDays(today(), 30) : today();
      await api.create('chores', { ...s, turn, next_due, start_date: next_due });
      await ctx.refresh();
      toast('Added. Tap it to change the day.', 'good');
    },
  },
};
