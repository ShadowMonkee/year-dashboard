// Travel: all trips, and one page per trip with the day plan, bookings, packing and money.
import { PEOPLE, OWNERS, together } from '../who.js';
import { api, esc, today, addDays, parse, MONTHS, DOW, isoDow, daysBetween, fmtDate, fmtShort, money, money0, bar, pct, chip, empty, linkify, isWebLink, toast } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, inDays } from '../shared.js';
import { quickSpend } from '../spend.js';
import { tripForm, tripItemForm, transactionForm } from '../forms.js';
import { polaroid } from '../widgets.js';
import { trainScene } from '../dusk.js';
import { tripEnd } from '../occasions.js';

const byId = (list, id) => list.find((x) => x.id === Number(id));
const KIND_ICON = { flight: 'plane', train: 'train', car: 'car', stay: 'bed', food: 'meal', activity: 'star', other: 'pin' };
const current = (ctx) => ctx.d.trip(location.hash.split('/')[2]);
const shortDay = (s) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()].slice(0, 3)}`;
export function tripDates(t) {
  if (!t.start_date) return 'No dates yet';
  const end = tripEnd(t);
  if (end === t.start_date) return fmtShort(end);
  const year = end.slice(0, 4) === today().slice(0, 4) ? '' : ` ${end.slice(0, 4)}`;
  return `${t.start_date.slice(0, 7) === end.slice(0, 7) ? parse(t.start_date).getDate() : shortDay(t.start_date)} – ${shortDay(end)}${year}`;
}
const nights = (t) => (t.start_date ? daysBetween(t.start_date, tripEnd(t)) : 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- All trips ----------
function ticket(t, ctx) {
  const state = ctx.d.tripState(t);
  const todo = ctx.d.tripItems(t.id).filter((i) => i.booking === 'todo').length;
  const n = t.start_date ? daysBetween(today(), t.start_date) : null;
  const stub = state === 'now' ? `<b>${daysBetween(t.start_date, today()) + 1}</b><small>day of ${nights(t) + 1}</small>` : state === 'idea' ? `<b>?</b><small>someday</small>` : `<b>${n}</b><small>day${n === 1 ? '' : 's'} to go</small>`;
  const facts = [nights(t) ? plural(nights(t), 'night') : '', todo ? `${todo} to book` : '', ctx.d.packing(t.id).length ? `${pct(ctx.d.packedShare(t.id))} packed` : ''].filter(Boolean).join(' · ');
  return `<a class="tk is-${state}" href="#/travel/${t.id}"><span class="tk-main"><small>${esc(tripDates(t))}</small><b>${esc(t.title)}</b><span>${esc(t.place || '')}</span><em>${facts}</em>${t.owner !== 'us' ? chip(t.owner, ctx.names) : ''}</span><span class="tk-stub">${stub}</span></a>`;
}

function listPage(ctx) {
  const f = ctx.filter;
  const now = ctx.d.trips('now', f);
  const next = ctx.d.trips('next', f);
  const ideas = ctx.d.trips('idea', f);
  const past = ctx.d.trips('past', f).reverse();
  const lead = now[0] || next[0];
  const used = new Set(ctx.data.trips.map((t) => t.event_id));
  const loose = ctx.data.events.filter((e) => e.category === 'travel' && e.date >= today() && !used.has(e.id) && (e.recurrence || 'none') === 'none');
  const title = now[0] ? `Now: ${esc(now[0].title)}` : next[0] ? esc(next[0].title) : 'Where to next?';
  const sub = now[0] ? `Day ${daysBetween(now[0].start_date, today()) + 1} of ${nights(now[0]) + 1}. Enjoy it.` : next[0] ? `You leave ${inDays(daysBetween(today(), next[0].start_date))}.` : 'Plan the days, the bookings, the suitcase and the money in one place.';
  const wall = (label, list) => (list.length ? `<section class="bk-section"><h2>${label}</h2><div class="tk-grid">${list.map((t) => ticket(t, ctx)).join('')}</div></section>` : '');
  return `<section class="dusk">${trainScene(lead ? ctx.d.packedShare(lead.id) : 1)}<div class="dusk-text"><h1>${title}</h1><p>${sub}</p>
      <div class="dusk-actions"><button class="btn primary" data-action="addTrip">${icon('plus', 15)} New trip</button>${lead ? `<a class="btn glassy" href="#/travel/${lead.id}">Open the plan</a>` : ''}</div></div></section>
    ${loose.length ? `<div class="tr-loose"><p class="muted">On your calendar. Tap one to plan it here.</p><div class="gr-chips">${loose.map((e) => `<button class="chip-btn" data-action="tripFromEvent" data-id="${e.id}">${esc(e.title)}, ${fmtDate(e.date)}</button>`).join('')}</div></div>` : ''}
    ${wall('Now', now)}${wall('Coming up', next)}${wall('Ideas', ideas)}
    ${past.length ? `<section class="bk-section"><h2>Been there</h2><div class="polaroids wall">${past.map((t, i) => polaroid(t, i, { edit: 'openTrip', note: tripDates(t) })).join('')}</div></section>` : ''}
    ${ctx.data.trips.length ? '' : empty('No trips yet', 'Start with a name and a place. Dates can come later.', '')}`;
}

// ---------- One trip ----------
function itemRow(i) {
  const meta = [i.place, i.code ? `Code ${i.code}` : '', i.cost ? money(i.cost) : ''].filter(Boolean).map(esc).join(' · ');
  return `<li class="tp-item k-${i.kind}"><span class="tp-time">${esc(i.time || '')}</span><span class="tp-ic">${icon(KIND_ICON[i.kind] || 'pin', 16)}</span>
    <button class="tp-body" data-action="editItem" data-id="${i.id}"><b>${esc(i.title)}</b>${meta ? `<small>${meta}</small>` : ''}${i.notes ? `<small>${esc(i.notes)}</small>` : ''}</button>
    ${isWebLink(i.link) ? `<a class="icon-btn small" href="${esc(i.link)}" target="_blank" rel="noopener noreferrer" aria-label="Open the link of ${esc(i.title)}">${icon('link', 15)}</a>` : ''}
    ${i.booking === 'todo' ? '<span class="tp-ok tp-book">to book</span>' : i.booking === 'booked' ? `<span class="tp-ok" title="Booked">${icon('check', 14)} booked</span>` : ''}</li>`;
}

function dayPlan(t, ctx) {
  const items = ctx.d.tripItems(t.id);
  const loose = items.filter((i) => !i.date);
  const days = new Set(items.filter((i) => i.date).map((i) => i.date));
  const all = nights(t) <= 20;
  if (t.start_date && all) for (let day = t.start_date; day <= tripEnd(t); day = addDays(day, 1)) days.add(day);
  const stays = items.filter((i) => i.kind === 'stay' && i.date && i.end_date);
  return `<section class="card tp-card"><header class="card-head"><div><h2>Day plan</h2><p class="sub">${items.length ? plural(items.length, 'thing') + ' planned' : 'Flights, places to stay and things to do'}</p></div><button class="icon-btn round" data-action="addItem" aria-label="Add to the plan">${icon('plus', 16)}</button></header>
    ${[...days].sort().map((day) => {
      const n = t.start_date ? daysBetween(t.start_date, day) + 1 : 0;
      const inside = t.start_date && day >= t.start_date && day <= tripEnd(t);
      const stay = stays.find((s) => s.date < day && s.end_date > day);
      const list = items.filter((i) => i.date === day);
      return `<section class="tp-day ${day === today() ? 'is-today' : ''}"><h3><b>${parse(day).getDate()}</b><span>${DOW[isoDow(day) - 1]}${inside ? `<small>Day ${n}</small>` : `<small>${MONTHS[parse(day).getMonth()].slice(0, 3)}</small>`}</span></h3>
        <div>${list.length ? `<ul>${list.map(itemRow).join('')}</ul>` : ''}${stay ? `<p class="tp-stay">${icon('bed', 14)} ${esc(stay.title)}</p>` : ''}<button class="tp-add" data-action="addItem" data-date="${day}">${icon('plus', 13)} ${list.length ? 'Add' : 'Plan this day'}</button></div></section>`;
    }).join('')}
    ${loose.length ? `<h4 class="plain">Ideas without a day</h4><ul>${loose.map(itemRow).join('')}</ul>` : ''}
    ${!days.size && !loose.length ? '<p class="muted">Collect ideas now. Give them a day when you know your dates.</p>' : ''}
  </section>`;
}

// each = one per person, us = one to share
const SETS = {
  Basics: { each: ['Passport or ID', 'Underwear and socks', 'Toothbrush', 'Pyjamas', 'Medicine'], us: ['Phone chargers', 'Travel adapter', 'Toothpaste'] },
  Beach: { each: ['Swimwear', 'Sunglasses', 'Flip-flops'], us: ['Sun cream', 'Beach towels'] },
  Cold: { each: ['Warm jacket', 'Hat and gloves', 'Thermal layer'], us: ['Lip balm'] },
  Hiking: { each: ['Hiking boots', 'Rain jacket', 'Water bottle'], us: ['Plasters', 'Snacks'] },
};
function packingCard(t, ctx) {
  const list = ctx.d.packing(t.id).filter((p) => ctx.filter === 'all' || p.owner === ctx.filter || p.owner === 'us');
  const done = list.filter((p) => p.packed).length;
  const last = ctx.data.trips.filter((x) => x.id !== t.id && ctx.d.packing(x.id).length).sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''))[0];
  const owner = ctx.state.packOwner || ctx.defaultOwner();
  return `<section class="card"><header class="card-head"><div><h2>Suitcase</h2><p class="sub">${list.length ? `${done} of ${list.length} packed` : 'Each packed thing lights the train'}</p></div></header>
    ${list.length ? bar(done / list.length, 'thin') : ''}
    <form class="gr-add pk-add" data-submit="addPacking"><input name="title" value="${esc(ctx.state.packDraft || '')}" placeholder="Add a thing" aria-label="Add a thing to pack" autocomplete="off" enterkeyhint="done">
      <select name="owner" aria-label="Who packs it" data-change="packOwner" ${together() ? '' : 'hidden'}>${OWNERS.map((o) => `<option value="${o}" ${o === owner ? 'selected' : ''}>${esc(ctx.names[o])}</option>`).join('')}</select><button class="icon-btn round" aria-label="Add">${icon('plus', 16)}</button></form>
    ${OWNERS.map((o) => {
      const own = list.filter((p) => p.owner === o).sort((a, b) => a.packed - b.packed || a.id - b.id);
      return own.length ? `${together() ? `<h4 class="plain">${esc(ctx.names[o])}</h4>` : ''}<ul class="tasks">${own.map((p) => `<li class="task gr-item ${p.packed ? 'done' : ''}"><button class="tick" data-action="togglePacked" data-id="${p.id}" role="checkbox" aria-checked="${p.packed}" aria-label="${esc(p.title)}"><span></span></button><span class="task-body"><span class="task-title">${esc(p.title)}</span></span><button class="icon-btn small" data-action="removePacking" data-id="${p.id}" aria-label="Remove ${esc(p.title)}">${icon('close', 13)}</button></li>`).join('')}</ul>` : '';
    }).join('')}
    <div class="gr-chips pk-sets">${Object.keys(SETS).map((k) => `<button class="chip-btn" data-action="addSet" data-set="${k}">+ ${k}</button>`).join('')}${last ? `<button class="chip-btn" data-action="copyPacking" data-from="${last.id}">Copy from ${esc(last.title)}</button>` : ''}</div>
  </section>`;
}

function moneyCard(t, ctx) {
  const m = ctx.d.tripMoney(t.id);
  const all = ctx.shows('money'); // without the Money page: only the budget and the bookings
  const fund = t.fund_id ? ctx.d.fund(t.fund_id) : null;
  const saved = fund ? ctx.d.fundSaved(fund.id) : 0;
  return `<section class="card"><header class="card-head"><div><h2>Money</h2><p class="sub">${t.budget ? `Budget ${money0(t.budget)}` : 'No budget yet'}</p></div>${all ? '<button class="btn small" data-action="tripSpend">Log spending</button>' : ''}</header>
    ${all ? `<div class="row-between"><span>Spent</span><b class="${t.budget && m.spent > t.budget ? 'neg' : ''}">${money0(m.spent)}</b></div>${t.budget ? bar(m.spent / t.budget, `thin ${m.spent > t.budget ? 'over' : ''}`) : ''}` : ''}
    <div class="row-between tr-line"><span>Cost of the plan</span><span>${money0(m.planned)}</span></div>
    ${fund && all ? `<div class="row-between tr-line"><span>Saved in ${esc(fund.name)}</span><span>${money0(saved)} <small class="muted">/ ${money0(fund.target)}</small></span></div>${bar(fund.target ? saved / fund.target : 0, 'thin lav')}` : ''}
    ${all && m.rows.length ? `<ul class="hh-recent tr-spend">${m.rows.slice(0, 5).map((x) => `<li><button data-action="editSpend" data-id="${x.id}">${esc(x.note || ctx.d.category(x.category_id)?.name || 'Spending')}</button><small>${x.kind === 'income' ? '+' : ''}${money(x.amount)}</small></li>`).join('')}</ul>` : ''}
  </section>`;
}

function tripPage(t, ctx) {
  const state = ctx.d.tripState(t);
  const todo = ctx.d.tripItems(t.id).filter((i) => i.booking === 'todo');
  const when = state === 'next' ? `, ${inDays(daysBetween(today(), t.start_date))}` : state === 'now' ? `, day ${daysBetween(t.start_date, today()) + 1} of ${nights(t) + 1}` : '';
  return `<a class="link tr-back" href="#/travel">${icon('chevL', 15)} All trips</a>
    <section class="dusk">${trainScene(ctx.d.packedShare(t.id))}<div class="dusk-text"><h1>${esc(t.title)}</h1><p>${[t.place ? esc(t.place) : '', `${tripDates(t)}${when}`].filter(Boolean).join('<br>')}</p>
      <div class="dusk-actions"><button class="btn glassy" data-action="editTrip">${icon('pen', 14)} Edit trip</button></div></div></section>
    <div class="tr-cols"><div>${dayPlan(t, ctx)}</div><div>
      ${todo.length ? `<section class="card"><header class="card-head"><div><h2>Still to book</h2><p class="sub">Tap when it is done</p></div></header><ul class="tasks">${todo.map((i) => `<li class="task"><button class="tick" data-action="booked" data-id="${i.id}" aria-label="${esc(i.title)} is booked"><span></span></button><button class="task-body" data-action="editItem" data-id="${i.id}"><span class="task-title">${esc(i.title)}</span></button></li>`).join('')}</ul></section>` : ''}
      ${packingCard(t, ctx)}${moneyCard(t, ctx)}
      ${t.notes || t.image ? `<section class="card tr-notes">${t.image ? `<img src="${esc(t.image)}" alt="">` : ''}${t.notes ? `<p>${linkify(t.notes)}</p>` : ''}</section>` : ''}
    </div></div>`;
}

export default {
  render(ctx) {
    const id = location.hash.split('/')[2];
    if (!id) return listPage(ctx);
    const t = current(ctx);
    return t ? tripPage(t, ctx) : empty('This trip is gone', 'Someone deleted it.', '<a class="btn" href="#/travel">All trips</a>');
  },
  mount(root, ctx) {
    root.querySelector('.pk-add input')?.addEventListener('input', (e) => { ctx.state.packDraft = e.target.value; });
  },
  actions: {
    ...commonActions,
    openTrip(el) { location.hash = `#/travel/${el.dataset.id}`; },
    tripFromEvent(el, ctx) {
      const e = byId(ctx.data.events, el.dataset.id);
      tripForm(ctx, null, { title: e.title, place: e.location, owner: e.owner, start_date: e.date, notes: e.notes, event_id: e.id });
    },
    editTrip: (el, ctx) => tripForm(ctx, current(ctx)),
    addItem: (el, ctx) => tripItemForm(ctx, current(ctx), null, { date: el.dataset.date || '' }),
    editItem: (el, ctx) => tripItemForm(ctx, current(ctx), byId(ctx.data.trip_items, el.dataset.id)),
    async booked(el, ctx) { await api.update('trip_items', el.dataset.id, { booking: 'booked' }); await ctx.refresh(); toast('Booked. Tap it to add the code.', 'good'); },
    packOwner(el, ctx) { ctx.state.packOwner = el.value; },
    async addPacking(form, ctx) {
      const title = form.title.value.trim();
      if (!title) return;
      await api.create('trip_packing', { trip_id: current(ctx).id, title, owner: form.owner.value });
      ctx.state.packDraft = '';
      await ctx.refresh();
      document.querySelector('.pk-add input')?.focus({ preventScroll: true });
    },
    async addSet(el, ctx) {
      const { each, us } = SETS[el.dataset.set];
      await addMissing(ctx, [...PEOPLE.flatMap((owner) => each.map((title) => ({ title, owner }))), ...us.map((title) => ({ title, owner: 'us' }))]);
    },
    copyPacking: (el, ctx) => addMissing(ctx, ctx.d.packing(Number(el.dataset.from)).map(({ title, owner }) => ({ title, owner }))),
    async togglePacked(el, ctx) {
      const p = byId(ctx.data.trip_packing, el.dataset.id);
      await api.update('trip_packing', p.id, { packed: !p.packed });
      await ctx.refresh();
      if (!p.packed && ctx.d.packedShare(p.trip_id) === 1) toast('Everything is packed. Have a good trip!', 'good');
    },
    async removePacking(el, ctx) { await api.remove('trip_packing', el.dataset.id); await ctx.refresh(); },
    tripSpend: (el, ctx) => quickSpend(ctx, { trip: current(ctx) }),
    editSpend: (el, ctx) => transactionForm(ctx, byId(ctx.data.transactions, el.dataset.id)),
  },
};

// Add only what is not on the list yet. A trip for one person gets things for that person only.
async function addMissing(ctx, items) {
  const t = current(ctx);
  const key = (p) => `${p.owner}|${p.title.trim().toLowerCase()}`;
  const have = new Set(ctx.d.packing(t.id).map(key));
  const rows = items.filter((p) => t.owner === 'us' || p.owner === 'us' || p.owner === t.owner).filter((p) => !have.has(key(p))).map((p) => ({ ...p, trip_id: t.id }));
  if (rows.length) await api.create('trip_packing', rows);
  await ctx.refresh();
  toast(rows.length ? `${plural(rows.length, 'thing')} added` : 'All of these are on the list already');
}
