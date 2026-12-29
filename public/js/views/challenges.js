// Challenges: a fixed number of days, marked day by day with a moon.
import { esc, today, addDays, daysBetween, fmtDate, fmtRelative, chip } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, inDays, fx } from '../shared.js';
import { fireScene } from '../dusk.js';
import { challengeForm } from '../forms.js';
import { activeActions, dayButton } from '../active.js';
import { challengePeople, challengeEnd, challengeNeed } from '../rules.js';

const IDEAS = [
  { title: 'No sugar', days: 30, skips: 2 }, { title: '10,000 steps', days: 30, skips: 4 }, { title: 'No phone in bed', days: 14 },
  { title: 'Read 10 pages', days: 21 }, { title: 'No takeaway', days: 30 }, { title: 'Write one thank-you', days: 7 },
];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function moons(c, who, ctx) {
  const t = today();
  return `<div class="ch-moons">${Array.from({ length: c.days }, (_, i) => {
    const date = addDays(c.start_date, i);
    const mark = ctx.d.challengeMark(c, date, who)?.status;
    const label = `Day ${i + 1}, ${fmtDate(date)}: ${mark || (date > t ? 'to come' : 'not marked')}`;
    if (date > t) return `<span class="ch-day" title="${label}"><i class="moon next"></i></span>`;
    return `<button class="ch-day ${date === t ? 'is-today' : ''}" data-action="markDay" data-cycle="1" data-id="${c.id}" data-date="${date}" data-who="${who}" title="${label}" aria-label="${label}"><i class="moon ${mark || 'open'} ${fx.moon === `${c.id}|${date}|${who}` ? 'just' : ''}"></i></button>`;
  }).join('')}</div>`;
}

function person(c, who, ctx) {
  const done = ctx.d.challengeCount(c, who);
  const streak = ctx.d.challengeStreak(c, who);
  const past = ctx.d.challengeState(c) === 'past';
  const won = ctx.d.challengeWon(c, who);
  return `<div class="ch-person"><div class="row-between"><span>${chip(who, ctx.names)}</span><small>${past ? `${done} of ${c.days} · ${won ? 'won' : 'not this time'}` : `${done} done${streak > 1 ? ` · ${streak} in a row` : ''}`}</small></div>${moons(c, who, ctx)}</div>`;
}

function card(c, ctx) {
  const state = ctx.d.challengeState(c);
  const end = challengeEnd(c);
  const left = daysBetween(today(), end);
  const when = state === 'next' ? `Starts ${inDays(daysBetween(today(), c.start_date))} · ${plural(c.days, 'day')}` : state === 'past' ? `Ended ${fmtDate(end)}` : `Day ${ctx.d.challengeDay(c)} of ${c.days} · ${left ? `ends ${fmtRelative(end)}` : 'last day'}`;
  const open = state === 'past' && challengePeople(c).some((who) => !ctx.d.challengeWon(c, who) && Array.from({ length: c.days }, (_, i) => addDays(c.start_date, i)).some((day) => !ctx.d.challengeMark(c, day, who)));
  return `<section class="card ch-card"><header class="card-head"><div><h2>${esc(c.title)}</h2><p class="sub">${when}${c.skips && state !== 'past' ? ` · you may miss ${c.skips}` : ''}</p></div><button class="icon-btn round" data-action="editChallenge" data-id="${c.id}" aria-label="Edit ${esc(c.title)}">${icon('more', 16)}</button></header>
    ${c.notes ? `<p class="muted ch-notes">${esc(c.notes)}</p>` : ''}
    ${state === 'now' ? `<div class="ch-today"><span>Did it today?</span>${challengePeople(c).map((who) => dayButton(c, who, ctx)).join('')}</div>` : ''}
    ${state === 'next' ? '' : challengePeople(c).map((who) => person(c, who, ctx)).join('')}
    ${open ? '<p class="muted small">Some days are not marked. Tap them if you did it.</p>' : ''}
    ${c.reward || state === 'past' ? `<footer class="ch-foot">${c.reward ? `<span class="pp-gift">${icon('gift', 14)} ${esc(c.reward)}</span>` : ''}<span class="grow"></span>${state === 'past' ? `<button class="btn small" data-action="againChallenge" data-id="${c.id}">Do it again</button>` : ''}</footer>` : ''}</section>`;
}

export default {
  render(ctx) {
    const { d } = ctx;
    const now = d.challenges('now', ctx.filter);
    const next = d.challenges('next', ctx.filter);
    const past = d.challenges('past', ctx.filter).reverse();
    const best = now.flatMap((c) => challengePeople(c).map((who) => ({ n: d.challengeStreak(c, who), f: d.challengeStreak(c, who) / challengeNeed(c) })));
    const longest = Math.max(0, ...best.map((x) => x.n));
    const waiting = d.challengesWaiting(ctx.filter).length;
    const text = !now.length ? (next.length ? 'The wood is ready. The next challenge starts soon.' : 'Pick something small, and keep the fire burning for a few weeks.')
      : waiting ? `${longest > 1 ? `${longest} days in a row. ` : ''}The fire grows with each day you keep going.` : `${longest > 1 ? `${longest} days in a row. ` : ''}Everything is marked for today.`;
    const left = IDEAS.map((x, i) => [x, i]).filter(([x]) => !ctx.data.challenges.some((c) => c.title === x.title));
    const group = (title, list) => (list.length ? `<section class="bk-section">${title ? `<h2>${title}</h2>` : ''}<div class="ch-grid">${list.map((c) => card(c, ctx)).join('')}</div></section>` : '');
    return `<section class="dusk">${fireScene(Math.min(1, Math.max(0, ...best.map((x) => x.f))))}<div class="dusk-text"><h1>Challenges</h1><p>${text}</p><div class="dusk-actions"><button class="btn glassy" data-action="addChallenge">${icon('plus', 15)} New challenge</button></div></div></section>
      ${group('', now)}${group('Starts soon', next)}
      ${left.length ? `<section class="bk-section"><h2>Ideas</h2><div class="gr-chips">${left.map(([x, i]) => `<button class="chip-btn" data-action="ideaChallenge" data-i="${i}">+ ${esc(x.title)}, ${x.days} days</button>`).join('')}</div></section>` : ''}
      ${group('Finished', past)}`;
  },
  actions: {
    ...commonActions,
    ...activeActions,
    ideaChallenge: (el, ctx) => challengeForm(ctx, null, { ...IDEAS[Number(el.dataset.i)], owner: ctx.defaultOwner() }),
    againChallenge(el, ctx) { const { title, owner, days, skips, reward, notes } = ctx.d.challenge(el.dataset.id); challengeForm(ctx, null, { title, owner, days, skips, reward, notes }); },
  },
};
