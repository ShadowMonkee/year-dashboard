// The daily check on Today: about 20 seconds, only taps. It becomes one line when it is done.
import { esc, ds, today, addDays, api, toast, openForm, fmtRelative } from './lib.js';
import { icon } from './icons.js';
import { isPerson } from './who.js';
import { xpFloat } from './shared.js';
import { moodRow, MOODS, personSeg } from './widgets.js';
import { XP } from './model.js';
import { ENERGY, energyStep, checkOf, isTaken, medsOn } from './daily.js';

const HOURS = [4, 5, 6, 7, 8, 9, 10];
const clock = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const hoursText = (h) => `${Math.floor(h)} h${h % 1 ? ` ${Math.round((h % 1) * 60)} min` : ''}`;
const medText = (m) => [m.dose, m.time].filter(Boolean).map(esc).join(' · ');
const medButton = (m) => `<button class="dc-med ${m.taken ? 'on' : ''}" data-action="takeMed" data-id="${m.id}" aria-pressed="${m.taken}"><i aria-hidden="true">${icon('check', 14)}</i><span><b>${esc(m.title)}</b>${medText(m) ? `<small>${medText(m)}</small>` : ''}</span></button>`;

export function checkCard(ctx) {
  const who = ctx.person();
  const c = checkOf(ctx.data, who, today(), clock());
  const picker = isPerson(ctx.filter) ? '' : personSeg(ctx, 'check');
  const open = !c.done || ctx.state.checkOpen === who;
  if (!open) {
    const taken = c.meds.filter((m) => m.taken).length;
    const parts = [`${hoursText(c.sleep)} sleep`, `${MOODS[c.mood - 1][0]} ${MOODS[c.mood - 1][1]}`, `Energy ${energyStep(c.energy)[1].toLowerCase()}`, c.meds.length ? `${taken} of ${c.meds.length} taken` : ''].filter(Boolean);
    return `<section class="card daily is-done c12"><span class="dc-ok">${icon('check', 16)}</span><p><b>${esc(ctx.names[who])} checked in</b><span>${parts.map((x) => `<em>${x}</em>`).join('')}</span></p>
      ${c.waiting.length ? `<div class="dc-meds">${c.waiting.map(medButton).join('')}</div>` : ''}
      <div class="dc-end">${picker}<button class="btn small ghost" data-action="checkOpen">Change</button></div></section>`;
  }
  const n = c.steps.filter(Boolean).length;
  const base = c.sleep == null ? null : Math.floor(c.sleep);
  const left = c.meds.filter((m) => !m.taken && !m.later);
  return `<section class="card daily c12">
    <header class="card-head"><div><h2>Daily check</h2><p class="sub">${esc(ctx.names[who])}, ${n} of ${c.steps.length} done</p></div><div class="row-gap">${picker}${c.done ? '<button class="btn small" data-action="checkClose">Done</button>' : ''}</div></header>
    <div class="dc-grid ${c.meds.length ? 'has-meds' : ''}">
      <div class="dc-step"><h3>Hours slept${c.sleep == null ? '' : `<small>${hoursText(c.sleep)}</small>`}</h3>
        <div class="dc-hours">${HOURS.map((h) => `<button class="${h === base ? 'on' : ''}" data-action="checkSleep" data-h="${h}" aria-pressed="${h === base}" aria-label="${h} hours">${h}</button>`).join('')}<button class="${c.sleep % 1 ? 'on' : ''}" data-action="checkHalf" aria-pressed="${!!(c.sleep % 1)}" aria-label="Half an hour more" ${c.sleep == null ? 'disabled' : ''}>+½</button></div></div>
      <div class="dc-step"><h3>Mood</h3>${moodRow(c.mood)}</div>
      <div class="dc-step"><h3>Energy</h3><div class="moods" role="radiogroup" aria-label="How is your energy?">${ENERGY.map(([v, l]) => { const on = energyStep(c.energy)?.[0] === v; return `<button class="mood ${on ? 'on' : ''}" data-action="checkEnergy" data-v="${v}" role="radio" aria-checked="${on}"><span class="dc-bat" style="--f:${v}%"><i></i></span><small>${l}</small></button>`; }).join('')}</div></div>
      ${c.meds.length ? `<div class="dc-step"><h3>Medicine and supplements${left.length > 1 ? '<button class="link" data-action="takeAll">All taken</button>' : ''}</h3><div class="dc-meds">${c.meds.map(medButton).join('')}</div></div>` : ''}
    </div>
    ${c.meds.length ? '' : '<button class="link dc-add" data-action="addMed">Add medicine or supplements</button>'}
  </section>`;
}

// On the Health page: the list, with the last 7 days.
export function medsCard(ctx) {
  const who = ctx.person();
  const all = ctx.data.medicines.filter((m) => m.owner === who).sort((a, b) => a.stopped - b.stopped || (a.time || '').localeCompare(b.time || '') || a.id - b.id);
  const week = [...Array(7)].map((_, i) => addDays(today(), i - 6));
  return `<section class="card c12 md-card"><header class="card-head"><div><h2>Medicine and supplements</h2><p class="sub">${all.length ? 'The last 7 days. Tick them in the daily check on Today' : 'They appear in the daily check on Today'}</p></div><button class="btn small" data-action="addMed">Add</button></header>
    ${all.length ? `<ul class="md-list">${all.map((m) => `<li><button data-action="editMed" data-id="${m.id}" class="${m.stopped ? 'is-off' : ''}"><span><b>${esc(m.title)}</b><small>${m.stopped ? 'Stopped' : medText(m)}</small></span>
      <span class="md-week" role="img" aria-label="Taken on ${week.filter((d) => isTaken(ctx.data, m.id, d)).length} of the last 7 days">${week.map((d) => `<i class="${isTaken(ctx.data, m.id, d) ? 'on' : d >= ds(new Date(m.created_at)) && medsOn(ctx.data, who, d).some((x) => x.id === m.id) ? '' : 'free'}" title="${esc(fmtRelative(d))}"></i>`).join('')}</span></button></li>`).join('')}</ul>` : ''}</section>`;
}

export function medForm(ctx, row = null) {
  const owner = row?.owner || ctx.person();
  openForm({
    title: row ? 'Edit medicine' : `New for ${ctx.names[owner]}`,
    values: row || {},
    fields: [
      { name: 'title', label: 'Name', required: true, placeholder: 'For example Vitamin D' },
      { name: 'dose', label: 'How much', placeholder: 'For example 1 tablet' },
      { name: 'time', label: 'Reminder at', type: 'time', hint: 'Leave it empty for no reminder. Twice a day? Add it twice, each with its own time.', full: true },
      { name: 'days', label: 'Only on these days', type: 'days', full: true, hint: 'Choose none for every day.' },
      ...(row ? [{ name: 'stopped', label: 'Status', type: 'checkbox', checkLabel: 'I stopped taking this. Keep the old days', full: true }] : []),
    ],
    onSubmit: async (v) => {
      if (!v.title) throw new Error('Type a name.');
      const out = { ...v, time: v.time || null };
      if (row) await api.update('medicines', row.id, out); else await api.create('medicines', { ...out, owner });
      await ctx.refresh();
      toast(row ? 'Saved' : 'Added to the daily check', 'good');
    },
    onDelete: row ? async () => { await api.remove('medicines', row.id); await ctx.refresh(); toast('Deleted, with its old days'); } : null,
  });
}

const saveSleep = async (ctx, hours) => { await api.upsert('sleep_logs', { owner: ctx.person(), date: today(), hours }); await ctx.refresh(); };
export const medActions = {
  addMed: (el, ctx) => medForm(ctx),
  editMed: (el, ctx) => medForm(ctx, ctx.data.medicines.find((m) => m.id === Number(el.dataset.id))),
};
export const checkActions = {
  ...medActions,
  checkOpen(el, ctx) { ctx.state.checkOpen = ctx.person(); ctx.render(); },
  checkClose(el, ctx) { ctx.state.checkOpen = null; ctx.render(); },
  checkSleep: (el, ctx) => saveSleep(ctx, Number(el.dataset.h)),
  checkHalf(el, ctx) { const h = ctx.d.sleep(ctx.person(), today()); return saveSleep(ctx, h % 1 ? Math.floor(h) : h + 0.5); },
  async checkEnergy(el, ctx) {
    const owner = ctx.person();
    const had = ctx.d.journal(owner, today());
    await api.upsert('journal_entries', { owner, date: today(), energy: Number(el.dataset.v) });
    if (!had) xpFloat(el, XP.journal);
    await ctx.refresh();
  },
  async takeMed(el, ctx) {
    const id = Number(el.dataset.id);
    await api.upsert('medicine_logs', { medicine_id: id, date: today(), taken: !isTaken(ctx.data, id, today()) });
    await ctx.refresh();
  },
  async takeAll(el, ctx) {
    const due = checkOf(ctx.data, ctx.person(), today(), clock()).meds.filter((m) => !m.taken && !m.later);
    await api.upsert('medicine_logs', due.map((m) => ({ medicine_id: m.id, date: today(), taken: true })));
    await ctx.refresh();
  },
};
