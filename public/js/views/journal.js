// Journal: two minutes a day. Mood, energy, three good things, and what is on your mind.
import { isPerson } from '../who.js';
import { esc, today, addDays, parse, MONTHS, isoDow, api, toast, fmtRelative, whoSeg } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions, xpFloat } from '../shared.js';
import { moodRow, MOODS } from '../widgets.js';
import { tipAttr } from '../chart-tip.js';
import { XP } from '../model.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const PROMPTS = ['Something small that made you smile…', 'Someone you appreciate…', 'Something you did well…'];

function moodChart(entries, end) {
  const W = 300, Hh = 70, days = 30;
  const pts = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(end, i - days + 1);
    const e = entries.find((x) => x.date === date);
    if (e?.mood) pts.push([(i / (days - 1)) * W, Hh - 8 - ((e.mood - 1) / 4) * (Hh - 16), e.mood, date]);
  }
  if (!pts.length) return '<p class="muted small">Your mood line appears after a few entries.</p>';
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return `<svg class="mood-chart" data-chart="line" tabindex="0" viewBox="-6 0 ${W + 12} ${Hh}" preserveAspectRatio="none" aria-label="Mood, last 30 days">
    ${[1, 3, 5].map((m) => `<line x1="0" x2="${W}" y1="${Hh - 8 - ((m - 1) / 4) * (Hh - 16)}" y2="${Hh - 8 - ((m - 1) / 4) * (Hh - 16)}" class="mc-grid"/>`).join('')}
    <path d="${line}" class="mc-line" pathLength="1"/>
    ${pts.map(([x, y, m, date]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" class="mc-dot m${m}" ${tipAttr({ d: fmtRelative(date), rows: [['', MOODS[m - 1][1]]] }, esc)}/>`).join('')}
  </svg>`;
}

export default {
  render(ctx) {
    const who = ctx.person();
    const date = ctx.state.journalDate && ctx.state.journalDate <= today() ? ctx.state.journalDate : today();
    const dt = parse(date);
    const e = ctx.d.journal(who, date) || {};
    const mine = ctx.data.journal_entries.filter((x) => x.owner === who).sort((a, b) => b.date.localeCompare(a.date));
    const good = Array.isArray(e.good) ? e.good : ['', '', ''];
    const picker = isPerson(ctx.filter) ? '' : whoSeg('jp', who, ctx.names);
    return `<header class="page-head">
      <div><p class="eyebrow">Journal</p><h1>How are you, ${esc(ctx.names[who])}?</h1><p class="lead">${mine.length ? `${mine.length} entr${mine.length === 1 ? 'y' : 'ies'} so far.` : 'Your first entry.'} Two minutes a day is plenty.</p></div>
      <div class="page-actions">${picker}</div>
    </header>
    <div class="bento">
      <section class="card journal c8">
        <header class="card-head">
          <div><p class="eyebrow">${date === today() ? 'Today' : esc(fmtRelative(date))}</p><h2 class="big-h">${DAYS[isoDow(date) - 1]}, ${dt.getDate()} ${MONTHS[dt.getMonth()]}</h2></div>
          <div class="row-gap">
            <button class="icon-btn round" data-action="jDay" data-d="-1" aria-label="Previous day">${icon('chevL', 16)}</button>
            <button class="icon-btn round" data-action="jDay" data-d="1" aria-label="Next day" ${date >= today() ? 'disabled' : ''}>${icon('chevR', 16)}</button>
          </div>
        </header>
        <h3 class="j-label">How are you feeling?</h3>
        ${moodRow(e.mood, 'jMood')}
        <h3 class="j-label">${icon('battery', 16)} Energy</h3>
        <div class="energy"><input type="range" min="0" max="100" step="5" value="${e.energy ?? 50}" data-change="jEnergy" aria-label="How is your energy?" style="--v:${e.energy ?? 50}%"><div class="energy-scale"><span>Empty</span><span>Full</span></div></div>
        <h3 class="j-label">${icon('heart', 16)} Three good things</h3>
        <ol class="good">${PROMPTS.map((p, i) => `<li><input type="text" value="${esc(good[i] || '')}" placeholder="${esc(p)}" data-change="jGood" data-i="${i}" maxlength="200"></li>`).join('')}</ol>
        <h3 class="j-label">${icon('pen', 16)} On your mind</h3>
        <textarea class="j-note" rows="4" placeholder="Write freely. It saves when you click away." data-change="jNote">${esc(e.note || '')}</textarea>
        <p class="muted small saved-hint">${e.id ? `Saved ${e.updated_at ? new Date(e.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}` : `Saves as you go · +${XP.journal} XP for checking in`}</p>
      </section>
      <section class="card c4">
        <header class="card-head"><div><h2>Mood, last 30 days</h2><p class="sub">${esc(ctx.names[who])}</p></div></header>
        ${moodChart(mine, today())}
        <h3 class="j-label">Recent entries</h3>
        <ul class="history">${mine.slice(0, 10).map((x) => `<li><button data-action="jOpen" data-date="${x.date}"><span>${x.mood ? MOODS[x.mood - 1][0] : '·'} ${esc(fmtRelative(x.date))}</span><small>${esc((x.good || []).find(Boolean) || x.note || '')}</small></button></li>`).join('') || '<li class="muted small">No entries yet.</li>'}</ul>
      </section>
    </div>`;
  },
  actions: {
    ...commonActions,
    setPerson(el, ctx) { ctx.state.person = el.value; ctx.render(); },
    jDay(el, ctx) {
      const cur = ctx.state.journalDate || today();
      const next = addDays(cur, Number(el.dataset.d));
      ctx.state.journalDate = next > today() ? today() : next;
      ctx.render();
    },
    jOpen(el, ctx) { ctx.state.journalDate = el.dataset.date; ctx.render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    jMood: (el, ctx) => save(ctx, { mood: Number(el.dataset.mood) }, el),
    jEnergy: (el, ctx) => save(ctx, { energy: Number(el.value) }, el),
    jNote: (el, ctx) => save(ctx, { note: el.value }, el),
    jGood(el, ctx) {
      const date = ctx.state.journalDate || today();
      const cur = ctx.d.journal(ctx.person(), date)?.good;
      const good = Array.isArray(cur) ? [...cur] : ['', '', ''];
      good[Number(el.dataset.i)] = el.value.trim();
      return save(ctx, { good }, el);
    },
  },
};

async function save(ctx, patch, el) {
  const owner = ctx.person();
  const date = ctx.state.journalDate || today();
  const had = ctx.d.journal(owner, date);
  await api.upsert('journal_entries', { owner, date, ...patch });
  if (!had) xpFloat(el, XP.journal);
  await ctx.refresh();
  if (!had) toast(`+${XP.journal} XP for checking in. Thanks for checking in with yourself.`, 'good');
}
