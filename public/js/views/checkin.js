// Weekly check-in: score each life area, note wins, pick next week's focus.
import { PEOPLE, together } from '../who.js';
import { esc, today, weekStart, addDays, fmtDate, api, toast, whoSeg } from '../lib.js';
import { commonActions, flower, celebrate } from '../shared.js';

export default {
  render(ctx) {
    const { data, names } = ctx;
    const s = data.settings;
    const st = ctx.state;
    if (!st.ciOwner) st.ciOwner = ctx.person();
    st.ciWeek ||= weekStart(today());
    const owner = st.ciOwner;
    const existing = data.checkins.find((c) => c.owner === owner && c.week_start === st.ciWeek);
    const prev = data.checkins.filter((c) => c.owner === owner && c.week_start < st.ciWeek).sort((a, b) => b.week_start.localeCompare(a.week_start))[0];
    const scores = existing?.scores || prev?.scores || {};
    // Many flowers on top of each other say nothing, so a larger group sees one person at a time.
    const latest = (PEOPLE.length > 3 ? [owner] : PEOPLE).map((o) => ({ owner: o, scores: ctx.d.latestCheckin(o)?.scores })).filter((x) => x.scores);
    const history = data.checkins.filter((c) => c.owner === owner).sort((a, b) => b.week_start.localeCompare(a.week_start)).slice(0, 8);
    const avg = (c) => { const v = Object.values(c.scores || {}).map(Number).filter((n) => n > 0); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '–'; };

    return `<header class="page-head">
      <div><p class="eyebrow">Sunday ritual · 5 minutes${together() ? ' each' : ''}</p><h1>Weekly check-in</h1><p class="lead">How did each part of life feel this week? 1 = rough, 10 = great.</p></div>
    </header>
    <div class="grid checkin-grid">
      <section class="card">
        <form class="checkin-form" data-week="${st.ciWeek}">
          <div class="row-between wrap gap">
            ${whoSeg('ciOwner', owner, names, { change: 'setOwner', label: 'Who is checking in' })}
            <div class="btn-group">
              <button type="button" class="btn ghost small" data-action="prevWeek" aria-label="Previous week">‹</button>
              <span class="week-label">Week of ${fmtDate(st.ciWeek)}</span>
              <button type="button" class="btn ghost small" data-action="nextWeek" aria-label="Next week" ${st.ciWeek >= weekStart(today()) ? 'disabled' : ''}>›</button>
            </div>
          </div>
          ${existing ? '<p class="note">Already saved for this week. Changes will update it.</p>' : prev ? '<p class="note">Sliders start at last week’s scores.</p>' : ''}
          <div class="sliders">
            ${s.areas.map((a) => `<label class="slider"><span>${esc(a.label)}</span>
              <input type="range" min="1" max="10" step="1" name="score_${esc(a.key)}" value="${Number(scores[a.key]) || 5}">
              <output class="num">${Number(scores[a.key]) || 5}</output></label>`).join('')}
          </div>
          <div class="form-grid">
            <div class="field full"><label for="ci_wins">Wins this week</label><textarea id="ci_wins" name="wins" rows="2" placeholder="Big or small">${esc(existing?.wins || '')}</textarea></div>
            <div class="field full"><label for="ci_str">What was hard</label><textarea id="ci_str" name="struggles" rows="2">${esc(existing?.struggles || '')}</textarea></div>
            <div class="field full"><label for="ci_focus">One focus for next week</label><input id="ci_focus" name="focus" value="${esc(existing?.focus || '')}" placeholder="e.g. Two evenings without phones"></div>
          </div>
          <div class="modal-actions"><span class="grow"></span><button type="button" class="btn primary" data-action="saveCheckin">${existing ? 'Update check-in' : 'Save check-in'}</button></div>
        </form>
      </section>

      <section class="card balance">
        <header class="card-head"><div><p class="eyebrow">Latest scores</p><h2>Your balance</h2></div></header>
        ${flower(s.areas, latest, 300)}
        <div class="legend center">${latest.map((x) => `<span class="lg own-${x.owner}">${esc(names[x.owner])}</span>`).join('') || '<span class="muted small">No check-ins yet.</span>'}</div>
        ${history.length ? `<h4>${esc(names[owner])} · recent weeks</h4><ul class="history">${history.map((c) => `<li>
          <button data-action="openWeekCi" data-week="${c.week_start}"><span>${fmtDate(c.week_start)}</span><span class="num">avg ${avg(c)}</span></button>
          ${c.focus ? `<small>Focus: ${esc(c.focus)}</small>` : ''}</li>`).join('')}</ul>` : ''}
      </section>
    </div>`;
  },
  mount(root) {
    root.querySelectorAll('.slider input').forEach((r) => r.addEventListener('input', () => { r.nextElementSibling.textContent = r.value; }));
  },
  actions: {
    ...commonActions,
    setOwner(el, ctx) { ctx.state.ciOwner = el.value; ctx.render(); },
    prevWeek(el, ctx) { ctx.state.ciWeek = addDays(ctx.state.ciWeek, -7); ctx.render(); },
    nextWeek(el, ctx) { ctx.state.ciWeek = addDays(ctx.state.ciWeek, 7); ctx.render(); },
    openWeekCi(el, ctx) { ctx.state.ciWeek = el.dataset.week; ctx.render(); window.scrollTo(0, 0); },
    async saveCheckin(el, ctx) {
      const form = el.closest('form');
      const scores = {};
      for (const a of ctx.data.settings.areas) scores[a.key] = Number(form.querySelector(`[name="score_${a.key}"]`).value);
      const body = {
        owner: ctx.state.ciOwner,
        week_start: ctx.state.ciWeek,
        scores,
        wins: form.wins.value.trim(),
        struggles: form.struggles.value.trim(),
        focus: form.focus.value.trim(),
      };
      const existing = ctx.data.checkins.find((c) => c.owner === body.owner && c.week_start === body.week_start);
      if (existing) await api.update('checkins', existing.id, body);
      else await api.create('checkins', body);
      await ctx.refresh();
      celebrate('Check-in saved. See you next Sunday.');
    },
  },
};
