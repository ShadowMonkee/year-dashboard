// People: birthdays as a string of lights, gift ideas, and who to call.
import { api, esc, today, parse, MONTHS, daysBetween, daysInMonth, fmtDate, fmtRelative, money0, chip, empty, linkify, isWebLink, toast } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, personColor, inDays } from '../shared.js';
import { personForm, giftForm, talkForm, CIRCLES } from '../forms.js';
import { garland } from '../dusk.js';

const byId = (list, id) => list.find((x) => x.id === Number(id));
const current = (ctx) => ctx.d.person(location.hash.split('/')[2]);
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
const avatar = (p, big = '') => `<span class="pp-avatar c-${personColor(p)} ${big}" aria-hidden="true">${esc(initials(p.name))}</span>`;
const dayMonth = (s) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()]}`;
// Place on the garland, which starts with this month.
const yearFrac = (s) => (((parse(s).getMonth() - parse(today()).getMonth() + 12) % 12) + (parse(s).getDate() - 0.5) / daysInMonth(s)) / 12;

function birthdayText(p, ctx) {
  const b = ctx.d.birthday(p);
  if (!b) return '';
  return `${b.turns != null ? `Turns ${b.turns}` : 'Birthday'} ${b.days < 2 ? inDays(b.days) : `on ${dayMonth(b.on)}, ${inDays(b.days)}`}`;
}
function talkText(p, ctx) {
  const last = ctx.d.talks(p.id)[0];
  if (!last) return p.keep_days ? 'No talk noted yet' : '';
  const n = daysBetween(last.date, today());
  return n <= 0 ? 'Talked today' : n === 1 ? 'Talked yesterday' : `Talked ${n} days ago`;
}

function personCard(p, ctx) {
  const ideas = ctx.d.gifts(p.id).filter((g) => g.status === 'idea').length;
  const bought = ctx.d.gifts(p.id).some((g) => g.status === 'bought');
  const late = ctx.d.talkLate(p);
  const b = ctx.d.birthday(p);
  return `<article class="card pp-card"><button class="pp-main" data-action="openHref" data-href="#/people/${p.id}">${avatar(p)}<span><b>${esc(p.name)}</b>${b ? `<small class="${b.days <= 21 ? 'soon' : ''}">${birthdayText(p, ctx)}</small>` : ''}<small class="${late ? 'soon' : ''}">${talkText(p, ctx)}</small></span></button>
    <footer>${bought ? `<span class="pp-gift">${icon('gift', 14)} gift ready</span>` : ideas ? `<span class="pp-gift">${icon('gift', 14)} ${ideas} idea${ideas === 1 ? '' : 's'}</span>` : ''}${p.owner !== 'us' ? chip(p.owner, ctx.names) : ''}<span class="grow"></span><button class="btn small ${late ? '' : 'ghost'}" data-action="talked" data-id="${p.id}">${icon('chat', 14)} We talked</button></footer></article>`;
}

function listPage(ctx) {
  const people = ctx.d.people(ctx.filter);
  const withDay = people.map((p) => ({ p, b: ctx.d.birthday(p) })).filter((x) => x.b).sort((x, y) => x.b.days - y.b.days);
  const next = withDay[0];
  const late = people.filter((p) => ctx.d.talkLate(p)).sort((a, b) => ctx.d.talkLate(b) - ctx.d.talkLate(a));
  const used = new Set(ctx.data.people.map((p) => p.event_id));
  const loose = ctx.data.events.filter((e) => e.category === 'birthday' && !used.has(e.id));
  const bulbs = withDay.map(({ p, b }) => ({ id: p.id, name: p.name.split(' ')[0], label: birthdayText(p, ctx), color: personColor(p), frac: yearFrac(b.on), next: p === next.p })).sort((a, b) => a.frac - b.frac);
  bulbs.forEach((b, i) => { b.low = i > 0 && b.frac - bulbs[i - 1].frac < 0.06 && !bulbs[i - 1].low; }); // names that are close take a second row
  return `<header class="page-head"><div><p class="eyebrow">People</p><h1>Your people</h1><p class="lead">Birthdays, gift ideas, and a nudge to call.</p></div><div class="page-actions"><button class="btn primary" data-action="addPerson">${icon('plus', 15)} Add a person</button></div></header>
    <section class="card gl-card"><header class="card-head"><div><h2>${next ? (next.b.days === 0 ? `Happy birthday, ${esc(next.p.name)}!` : `${esc(next.p.name)} is next`) : 'Birthdays'}</h2><p class="sub">${next ? birthdayText(next.p, ctx) : 'Each birthday becomes a light on the year'}</p></div></header>${garland(bulbs, yearFrac(today()), parse(today()).getMonth())}</section>
    ${loose.length ? `<div class="tr-loose"><p class="muted">Birthdays on your calendar. Tap one to add the person.</p><div class="gr-chips">${loose.map((e) => `<button class="chip-btn" data-action="personFromEvent" data-id="${e.id}">${esc(e.title)}</button>`).join('')}</div></div>` : ''}
    ${late.length ? `<section class="bk-section"><h2>Time to say hello</h2><div class="pp-grid">${late.map((p) => personCard(p, ctx)).join('')}</div></section>` : ''}
    ${CIRCLES.map(([k, label]) => { const list = people.filter((p) => p.circle === k && !late.includes(p)); return list.length ? `<section class="bk-section"><h2>${label}</h2><div class="pp-grid">${list.map((p) => personCard(p, ctx)).join('')}</div></section>` : ''; }).join('')}
    ${people.length ? '' : `<div class="bk-section">${empty('Nobody here yet', 'Add parents, siblings and close friends. Their birthdays then show on the calendar by themselves.', '<button class="btn" data-action="addPerson">Add the first person</button>')}</div>`}`;
}

function giftRow(g) {
  const meta = [g.cost ? money0(g.cost) : '', g.given_on ? `given ${fmtDate(g.given_on)}` : '', g.notes].filter(Boolean).map(esc).join(' · ');
  return `<li class="task gr-item ${g.status === 'bought' ? 'done' : ''}">${g.status === 'given' ? `<span class="tp-ic">${icon('gift', 16)}</span>` : `<button class="tick" data-action="toggleGift" data-id="${g.id}" role="checkbox" aria-checked="${g.status === 'bought'}" aria-label="${esc(g.title)} is bought"><span></span></button>`}
    <button class="task-body" data-action="editGift" data-id="${g.id}"><span class="pp-gname">${esc(g.title)}</span>${meta ? `<span class="task-meta">${meta}</span>` : ''}</button>
    ${isWebLink(g.link) ? `<a class="icon-btn small" href="${esc(g.link)}" target="_blank" rel="noopener noreferrer" aria-label="Open the link">${icon('link', 15)}</a>` : ''}
    ${g.status === 'bought' ? `<button class="btn small" data-action="giveGift" data-id="${g.id}">Given</button>` : ''}</li>`;
}

function personPage(p, ctx) {
  const gifts = ctx.d.gifts(p.id);
  const group = (s) => gifts.filter((g) => g.status === s).sort((a, b) => (b.given_on || '').localeCompare(a.given_on || '') || b.id - a.id);
  const list = (label, rows) => (rows.length ? `${label ? `<h4 class="plain">${label}</h4>` : ''}<ul class="tasks">${rows.map(giftRow).join('')}</ul>` : '');
  const talks = ctx.d.talks(p.id);
  const tel = (p.phone || '').replace(/[^\d+]/g, '');
  return `<a class="link tr-back" href="#/people">${icon('chevL', 15)} All people</a>
    <header class="page-head pp-head"><div class="pp-id">${avatar(p, 'big')}<div><h1>${esc(p.name)}</h1><p class="lead">${[birthdayText(p, ctx), talkText(p, ctx)].filter(Boolean).join('<br>')}</p></div></div>
      <div class="page-actions">${tel ? `<a class="btn" href="tel:${tel}">${icon('phone', 15)} Call</a><a class="btn" href="sms:${tel}">${icon('chat', 15)} Message</a>` : ''}<button class="btn ghost" data-action="editPerson">${icon('pen', 14)} Edit</button></div></header>
    <div class="bento">
      <section class="card c6"><header class="card-head"><div><h2>Gifts</h2><p class="sub">Tick a gift when it is bought</p></div></header>
        <form class="gr-add" data-submit="addGift"><input name="title" placeholder="A gift idea" aria-label="Add a gift idea" autocomplete="off" enterkeyhint="done"><button class="icon-btn round" aria-label="Add">${icon('plus', 16)}</button></form>
        ${list('', group('bought'))}${list(gifts.some((g) => g.status !== 'idea') ? 'Ideas' : '', group('idea'))}${list('Given before', group('given'))}
        ${gifts.length ? '' : '<p class="muted">Note ideas when they mention something. You will thank yourself in December.</p>'}</section>
      <section class="card c6"><header class="card-head"><div><h2>Talks</h2><p class="sub">${p.keep_days ? `You want to talk every ${p.keep_days === 7 ? 'week' : `${p.keep_days} days`}` : 'What is new with them'}</p></div></header>
        <form class="gr-add" data-submit="addTalk"><input name="note" placeholder="We talked today about…" aria-label="What did you talk about today?" autocomplete="off" enterkeyhint="done"><button class="icon-btn round" aria-label="Add">${icon('plus', 16)}</button></form>
        ${talks.length ? `<ul class="pp-talks">${talks.slice(0, 12).map((x) => `<li><button data-action="editTalk" data-id="${x.id}"><small>${esc(fmtRelative(x.date))}${x.date.slice(0, 4) === today().slice(0, 4) ? '' : ` ${x.date.slice(0, 4)}`} · ${esc(ctx.names[x.owner])}</small><span>${esc(x.note || 'Talked')}</span></button></li>`).join('')}</ul>` : '<p class="muted">Write one line after a call. Next time you remember what to ask.</p>'}</section>
      ${p.likes || p.notes ? `<section class="card c12 pp-notes">${p.likes ? `<div><h2>Good to know</h2><p>${linkify(p.likes)}</p></div>` : ''}${p.notes ? `<div><h2>Notes</h2><p>${linkify(p.notes)}</p></div>` : ''}</section>` : ''}
    </div>`;
}

export default {
  render(ctx) {
    if (!location.hash.split('/')[2]) return listPage(ctx);
    const p = current(ctx);
    return p ? personPage(p, ctx) : empty('This person is gone', 'Someone deleted this page.', '<a class="btn" href="#/people">All people</a>');
  },
  actions: {
    ...commonActions,
    editPerson: (el, ctx) => personForm(ctx, current(ctx)),
    personFromEvent(el, ctx) {
      const e = byId(ctx.data.events, el.dataset.id);
      const name = e.title.replace(/['’]s\s+(\d+\w*\s+)?birthday.*$/i, '').replace(/^\s*birthday\s*(of|:|-)?\s*/i, '').replace(/\s+birthday\s*$/i, '').trim();
      // The date on the calendar is rarely the year of birth.
      personForm(ctx, null, { name: name || e.title, birthday: e.date, year_known: false, owner: e.owner, notes: e.notes, event_id: e.id });
    },
    async addGift(form, ctx) {
      const title = form.title.value.trim();
      if (!title) return;
      await api.create('gifts', { person_id: current(ctx).id, title });
      await ctx.refresh();
      document.querySelector('[data-submit=addGift] input')?.focus({ preventScroll: true });
    },
    editGift: (el, ctx) => giftForm(ctx, byId(ctx.data.gifts, el.dataset.id)),
    async toggleGift(el, ctx) {
      const g = byId(ctx.data.gifts, el.dataset.id);
      await api.update('gifts', g.id, { status: g.status === 'bought' ? 'idea' : 'bought' });
      await ctx.refresh();
    },
    async giveGift(el, ctx) { await api.update('gifts', el.dataset.id, { status: 'given', given_on: today() }); await ctx.refresh(); toast('Given. It stays in the list, so you do not give it twice.', 'good'); },
    async addTalk(form, ctx) {
      const note = form.note.value.trim();
      if (!note) return;
      const p = current(ctx);
      const same = ctx.d.talks(p.id).find((x) => x.date === today() && !x.note); // "We talked" was tapped before
      if (same) await api.update('person_talks', same.id, { note });
      else await api.create('person_talks', { person_id: p.id, date: today(), owner: ctx.defaultOwner(), note });
      await ctx.refresh();
    },
    editTalk: (el, ctx) => talkForm(ctx, byId(ctx.data.person_talks, el.dataset.id)),
  },
};
