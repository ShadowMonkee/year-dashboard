// Health: the values of the smart scale, over time.
import { isPerson, together } from '../who.js';
import { esc, today, addDays, daysBetween, parse, MONTHS, api, toast, openForm, showWindow, empty, whoSeg } from '../lib.js';
import { icon } from '../icons.js';
import { commonActions } from '../shared.js';
import { tipAttr } from '../chart-tip.js';
import { medsCard, medActions } from '../check.js';
import { METRICS, AI_TEXT, parseBody, lastTwo } from '../body.js';

const RANGES = [['90', '3 months'], ['365', '1 year'], ['0', 'All']];
const day = (s) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()].slice(0, 3)}${s.slice(0, 4) === today().slice(0, 4) ? '' : ` ${s.slice(0, 4)}`}`;
const num = (ctx, v, dec) => Number(v).toLocaleString(ctx.data.settings.numberLocale, { minimumFractionDigits: 0, maximumFractionDigits: dec });
const show = (ctx, m, v) => `${num(ctx, v, m.dec)}${m.unit ? (m.unit === '%' ? ' %' : ` ${m.unit}`) : ''}`;
const change = (ctx, m, now, before) => {
  const d = Number((now[m.key] - before[m.key]).toFixed(m.dec));
  return d ? `${d > 0 ? '+' : '−'}${show(ctx, m, Math.abs(d))}` : 'no change';
};
const rowsOf = (ctx, who = ctx.person()) => ctx.data.body_logs.filter((x) => x.owner === who).sort((a, b) => b.date.localeCompare(a.date));

function chart(ctx, m, rows, range) {
  const from = range ? addDays(today(), -range) : '';
  const pts = rows.filter((x) => x[m.key] != null && x.date >= from).reverse();
  if (!pts.length) return `<p class="muted hb-none">No ${esc(m.label.toLowerCase())} in this time.</p>`;
  const vals = pts.map((x) => x[m.key]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.15, m.max / 400);
  const span = Math.max(1, daysBetween(pts[0].date, pts.at(-1).date));
  const at = pts.map((x) => [pts.length === 1 ? 50 : (daysBetween(pts[0].date, x.date) / span) * 100, 100 - ((x[m.key] - lo + pad) / (hi - lo + 2 * pad)) * 100, x]);
  return `<div class="hb-chart" role="group" aria-label="${esc(m.label)} from ${day(pts[0].date)} to ${day(pts.at(-1).date)}: lowest ${show(ctx, m, lo)}, highest ${show(ctx, m, hi)}">
    <div class="hb-plot" data-chart="line" tabindex="0" aria-label="${esc(m.label)}: use the left and right arrow keys to read each value"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="mc-line" pathLength="1" d="${at.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')}"/></svg>
    ${at.map(([x, y, r], i) => `<i style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%" ${tipAttr({ d: day(r.date) + (r.time ? `, ${r.time}` : ''), rows: [['', show(ctx, m, r[m.key])]], note: i ? `${change(ctx, m, r, at[i - 1][2])} since ${day(at[i - 1][2].date)}` : '' }, esc)}></i>`).join('')}</div>
    <div class="hb-side" aria-hidden="true"><span>${num(ctx, hi, m.dec)}</span>${hi === lo ? '' : `<span>${num(ctx, lo, m.dec)}</span>`}</div>
    <div class="hb-days" aria-hidden="true"><span>${day(pts[0].date)}</span>${pts.length > 1 ? `<span>${day(pts.at(-1).date)}</span>` : ''}</div>
  </div>${pts.length === 1 ? '<p class="muted small">The line starts with the second weighing.</p>' : ''}`;
}

export function bodyForm(ctx, row = null) {
  const owner = row?.owner || ctx.person();
  openForm({
    title: row ? 'Edit weighing' : 'New weighing',
    values: row || { date: today() },
    fields: [
      { name: 'date', label: 'Date', type: 'date', required: true, max: today() },
      { name: 'time', label: 'Time', type: 'time' },
      ...METRICS.map((m) => ({ name: m.key, label: m.unit ? `${m.label}, ${m.unit}` : m.label, type: 'number', step: 'any', required: m.key === 'weight_kg' && !row })),
      { name: 'body_type', label: 'Body type', full: true },
    ],
    onSubmit: async (v) => {
      if (v.date > today()) throw new Error('That day is still to come.');
      if (ctx.data.body_logs.some((x) => x.owner === owner && x.date === v.date && x.id !== row?.id)) throw new Error('That day has a weighing already. Edit that one.');
      const bad = METRICS.find((m) => v[m.key] !== '' && v[m.key] != null && (v[m.key] < m.min || v[m.key] > m.max));
      if (bad) throw new Error(`${bad.label} must be from ${bad.min} to ${bad.max}.`);
      if (!METRICS.some((m) => v[m.key] !== '' && v[m.key] != null)) throw new Error('Type at least one value.');
      if (row) await api.update('body_logs', row.id, v); else await api.create('body_logs', { ...v, owner });
      await ctx.refresh();
      toast('Saved', 'good');
    },
    onDelete: row ? async () => { await api.remove('body_logs', row.id); await ctx.refresh(); toast('Weighing deleted'); } : null,
  });
}

async function copy(text, dlg) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no https: use the old way */ }
  const t = document.createElement('textarea');
  t.value = text;
  t.readOnly = true;
  t.className = 'hb-off';
  dlg.append(t);
  t.select();
  t.setSelectionRange(0, text.length);
  const ok = document.execCommand('copy');
  t.remove();
  return ok;
}

export function bodyImport(ctx) {
  let owner = ctx.person();
  let read = { days: [], errors: [] };
  const dlg = document.createElement('dialog');
  dlg.className = 'modal hb-import';
  dlg.innerHTML = `<form class="form" novalidate>
    <header class="modal-head"><h2>Import scale results</h2><button type="button" class="icon-btn" data-x aria-label="Close">${icon('close', 18)}</button></header>
    <div class="hb-body">
      <section class="hb-step"><div><h3>1. Ask an AI</h3><p>Give it your screenshots with this text. It explains the format and has an example.</p></div>
        <button type="button" class="btn" data-copy>Copy the text for the AI</button>
        <details><summary>See the text and the example</summary><pre tabindex="0">${esc(AI_TEXT)}</pre></details></section>
      <section class="hb-step"><div><h3><label for="hb_json">2. Paste the answer</label></h3><p>One day or many days at once.</p></div>
        <textarea id="hb_json" rows="6" spellcheck="false" autocapitalize="off" autocorrect="off" placeholder='[{ "date": "2026-01-15", "weight_kg": 80.5 }]'></textarea>
        <div class="row-gap wrap">${navigator.clipboard?.readText ? '<button type="button" class="btn small" data-paste>Paste</button>' : ''}<label class="btn small hb-file">Choose a file<input type="file" accept=".json,.txt,application/json,text/plain"></label></div></section>
      ${together() ? `<fieldset class="hb-who"><legend>These results are for</legend>${whoSeg('owner', owner, ctx.names, { change: '' })}</fieldset>` : ''}
      <div class="hb-found" role="status"></div>
    </div>
    <footer class="modal-actions"><span class="grow"></span><button type="button" class="btn ghost" data-close data-x>Cancel</button><button type="submit" class="btn primary" disabled>Import</button></footer>
  </form>`;
  document.body.append(dlg);
  const $ = (q) => dlg.querySelector(q);
  const box = $('textarea');
  const go = $('[type=submit]');
  const close = () => { dlg.close(); dlg.remove(); };
  const draw = () => {
    const mine = rowsOf(ctx, owner);
    read = parseBody(box.value, mine);
    const n = read.days.length;
    go.disabled = !n;
    go.textContent = n ? `Import ${n} day${n === 1 ? '' : 's'}` : 'Import';
    $('.hb-found').innerHTML = `${read.errors.length ? `<ul class="hb-errors">${read.errors.slice(0, 6).map((x) => `<li>${esc(x)}</li>`).join('')}${read.errors.length > 6 ? `<li>And ${read.errors.length - 6} more.</li>` : ''}</ul>` : ''}
      ${n ? `<ul class="hb-list">${read.days.map(({ row, warnings, twice }) => {
        const old = mine.find((x) => x.date === row.date);
        const count = METRICS.filter((m) => row[m.key] != null).length;
        return `<li><span><b>${day(row.date)}</b><small>${count} value${count === 1 ? '' : 's'}${old ? ', updates the saved day' : ''}${twice ? ', the last weighing of the day' : ''}</small></span><b class="num">${row.weight_kg ? show(ctx, METRICS[0], row.weight_kg) : ''}</b>${warnings.map((w) => `<small class="hb-warn">${esc(w)}</small>`).join('')}</li>`;
      }).join('')}</ul>` : ''}`;
  };
  box.addEventListener('input', draw);
  dlg.addEventListener('change', async (e) => {
    if (e.target.name === 'owner') { owner = e.target.value; draw(); }
    if (e.target.type === 'file' && e.target.files[0]) { box.value = (await e.target.files[0].text()).slice(0, 2e6); e.target.value = ''; draw(); }
  });
  dlg.addEventListener('click', async (e) => {
    if (e.target === dlg || e.target.closest('[data-x]')) return close();
    const b = e.target.closest('[data-copy], [data-paste]');
    if (!b) return;
    if ('copy' in b.dataset) {
      const ok = await copy(AI_TEXT, dlg);
      b.textContent = ok ? 'Copied' : 'Open the text below and copy it';
      if (!ok) $('details').open = true;
      if (ok) setTimeout(() => { b.textContent = 'Copy the text for the AI'; }, 2500);
    } else {
      try { box.value = await navigator.clipboard.readText(); draw(); } catch { box.focus(); }
    }
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!read.days.length || go.disabled) return;
    go.disabled = true;
    const n = read.days.length;
    try {
      // A day that exists keeps the values that the import does not have. All days are saved, or none.
      await api.upsert('body_logs', read.days.map(({ row }) => { const { time, ...rest } = row; return { ...rest, ...(time ? { time } : {}), owner }; }));
    } catch (err) {
      go.disabled = false;
      $('.hb-found').insertAdjacentHTML('afterbegin', `<ul class="hb-errors"><li>${esc(err.message)}</li></ul>`);
      return;
    }
    close();
    ctx.state.person = owner;
    await ctx.refresh();
    ctx.render();
    toast(`${n} day${n === 1 ? '' : 's'} imported for ${ctx.names[owner]}`, 'good');
  });
  showWindow(dlg, box);
}

export default {
  render(ctx) {
    const who = ctx.person();
    const rows = rowsOf(ctx, who);
    const st = ctx.state;
    const picker = isPerson(ctx.filter) ? '' : whoSeg('hp', who, ctx.names);
    const head = `<header class="page-head"><div><p class="eyebrow">Health</p><h1>${esc(ctx.names[who])}’s body</h1></div>
      <div class="page-actions">${picker}<button class="btn primary" data-action="importBody">Import results</button></div></header>`;
    if (!rows.length) return `${head}<section class="card">${empty('No weighings yet', 'Take screenshots of your scale app. An AI turns them into text that you paste here.', '<div class="row-gap wrap hb-start"><button class="btn primary" data-action="importBody">Import results</button><button class="btn" data-action="addBody">Type them</button></div>')}</section><div class="bento mt-s">${medsCard(ctx)}</div>`;

    const m = METRICS.find((x) => x.key === st.bodyMetric && rows.some((r) => r[x.key] != null)) || METRICS.find((x) => rows.some((r) => r[x.key] != null));
    const { now, before } = lastTwo(rows, m.key);
    const range = st.bodyRange ?? '365';
    const type = rows.find((x) => x.body_type)?.body_type;
    const many = st.bodyAll ? rows : rows.slice(0, 8);
    return `${head}
    <div class="bento">
      <section class="card c12 hb-main">
        <div class="hb-top"><div><p class="eyebrow">${esc(m.label)} · ${day(now.date)}</p><p class="mo-big">${show(ctx, m, now[m.key])}</p>
          <p class="muted">${before ? `${change(ctx, m, now, before)} since ${day(before.date)}` : 'Your first weighing'}</p></div>
          <div class="seg">${RANGES.map(([v, l]) => `<label class="seg-opt"><input type="radio" name="hr" value="${v}" data-change="bodyRange" ${range === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
        ${chart(ctx, m, rows, Number(range))}
      </section>
      <section class="card c7">
        <header class="card-head"><div><h2>All values</h2><p class="sub">Tap one to see its line</p></div></header>
        <ul class="hb-values">${METRICS.map((x) => {
          const v = lastTwo(rows, x.key);
          if (!v.now) return '';
          return `<li><button data-action="bodyMetric" data-key="${x.key}" aria-pressed="${x === m}"><span>${esc(x.label)}${v.now.date === rows[0].date ? '' : `<small>${day(v.now.date)}</small>`}</span><small class="num">${v.before ? change(ctx, x, v.now, v.before) : ''}</small><b class="num">${show(ctx, x, v.now[x.key])}</b></button></li>`;
        }).join('')}</ul>
        ${type ? `<p class="muted small hb-type">Body type on the scale: ${esc(type)}</p>` : ''}
      </section>
      <section class="card c5">
        <header class="card-head"><div><h2>Weighings</h2><p class="sub">${rows.length} day${rows.length === 1 ? '' : 's'}</p></div><button class="btn small" data-action="addBody">Add</button></header>
        <ul class="hb-log">${many.map((x) => `<li><button data-action="editBody" data-id="${x.id}"><span>${esc(day(x.date))}${x.time ? `<small>${esc(x.time)}</small>` : ''}</span>${x.body_fat_pct != null ? `<small class="num">${show(ctx, METRICS[1], x.body_fat_pct)} fat</small>` : ''}<b class="num">${x.weight_kg != null ? show(ctx, METRICS[0], x.weight_kg) : '–'}</b></button></li>`).join('')}</ul>
        ${rows.length > many.length ? '<button class="btn small ghost" data-action="bodyAll">Show all</button>' : ''}
      </section>
      ${medsCard(ctx)}
    </div>`;
  },
  actions: {
    ...commonActions,
    ...medActions,
    setPerson(el, ctx) { ctx.state.person = el.value; ctx.render(); },
    importBody: (el, ctx) => bodyImport(ctx),
    addBody: (el, ctx) => bodyForm(ctx),
    editBody: (el, ctx) => bodyForm(ctx, ctx.data.body_logs.find((x) => x.id === Number(el.dataset.id))),
    bodyAll(el, ctx) { ctx.state.bodyAll = true; ctx.render(); },
    bodyRange(el, ctx) { ctx.state.bodyRange = el.value; ctx.render(); },
    bodyMetric(el, ctx) {
      ctx.state.bodyMetric = el.dataset.key;
      ctx.render();
      const top = document.querySelector('.hb-main');
      if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  },
};
