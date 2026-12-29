// Goals: yearly goals grouped by life area, each with its tasks.
import { esc, today, addDays, visible, pct, bar, chip, fmtDate, isRecurring, money0, empty, api, toast, openForm } from '../lib.js';
import { commonActions, taskRow } from '../shared.js';
import { icon } from '../icons.js';

const AREA_COLORS = ['var(--peach)', 'var(--lavender)', 'var(--sage)', 'var(--rose)', 'var(--sky)', 'var(--sand)'];
function miniRing(p, color) {
  const r = 14, c = 2 * Math.PI * r;
  return `<svg class="mini-ring" width="36" height="36" viewBox="0 0 36 36" style="color:${color}"><circle cx="18" cy="18" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="3"/>
    <circle cx="18" cy="18" r="${r}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p)).toFixed(1)}" transform="rotate(-90 18 18)"/>
    <text x="18" y="18" text-anchor="middle" dominant-baseline="central">${Math.round(p * 100)}</text></svg>`;
}
function yearBoard(ctx, goals, year, areas) {
  const done = goals.filter((g) => ctx.d.goalProgress(g) >= 1).length;
  const cols = areas.map((a, i) => {
    const list = goals.filter((g) => (g.area || '') === a.key);
    if (!list.length) return '';
    const color = AREA_COLORS[i % AREA_COLORS.length];
    return `<div class="board-col"><h4 style="color:${color}"><i style="background:${color}"></i>${esc(a.label)}</h4>
      ${list.map((g) => `<button class="board-goal" data-action="openGoal" data-id="${g.id}">${miniRing(ctx.d.goalProgress(g), color)}<span><b>${esc(g.title)}</b><small>${progressLine(g, ctx)}</small></span></button>`).join('')}</div>`;
  }).join('');
  return `<section class="card year-board">
    <p class="eyebrow">The year board</p>
    <div class="board-year"><button class="icon-btn round" data-action="goalYear" data-d="-1" aria-label="Previous year">${icon('chevL', 16)}</button><span>${year}</span><button class="icon-btn round" data-action="goalYear" data-d="1" aria-label="Next year">${icon('chevR', 16)}</button></div>
    <p class="sub">${goals.length} goal${goals.length === 1 ? '' : 's'}, ${done} done. One small step at a time.</p>
    ${goals.length ? `<div class="board-cols">${cols}</div>` : ''}
  </section>`;
}

function progressLine(g, ctx) {
  const { d } = ctx;
  if (g.kind === 'number') return `${+(g.current_value || 0)} / ${+(g.target_value || 0)} ${esc(g.unit || '')}`;
  if (g.kind === 'fund') {
    const f = d.fund(g.fund_id);
    return f ? `${money0(d.fundSaved(f.id))} / ${money0(f.target)} in ${esc(f.name)}` : 'No fund linked';
  }
  const steps = d.tasksForGoal(g.id).filter((t) => !isRecurring(t));
  return steps.length ? `${steps.filter((t) => d.isDoneOnce(t)).length} of ${steps.length} steps` : 'Add steps to track progress';
}

function goalCard(g, ctx) {
  const { d } = ctx;
  const p = d.goalProgress(g);
  const t = today();
  const tasks = d.tasksForGoal(g.id);
  const steps = tasks.filter((x) => !isRecurring(x));
  const routines = tasks.filter(isRecurring);
  const open = ctx.state.openGoals?.has(g.id);
  return `<article class="goal ${p >= 1 ? 'complete' : ''}" id="goal-${g.id}">
    <header class="goal-head">
      <button class="goal-title" data-action="toggleGoal" data-id="${g.id}" aria-expanded="${!!open}">
        <span class="caret">${open ? '▾' : '▸'}</span>
        <span><b>${esc(g.title)}</b><small>${progressLine(g, ctx)}${g.due_date ? ` · by ${fmtDate(g.due_date)}` : ''}</small></span>
      </button>
      ${chip(g.owner, ctx.names)}
      <span class="goal-pct num">${pct(p)}</span>
    </header>
    ${bar(p)}
    ${open ? `<div class="goal-body">
      ${g.why ? `<p class="why">“${esc(g.why)}”</p>` : ''}
      ${g.kind === 'number' ? `<div class="inline-update"><label>Update progress <input type="number" step="any" value="${+(g.current_value || 0)}" data-change="setGoalValue" data-id="${g.id}"> ${esc(g.unit || '')}</label></div>` : ''}
      ${steps.length ? `<h4>Steps</h4><ul class="tasks">${steps.map((x) => taskRow(x, x.due_date || t, ctx, { showDate: true, hideGoal: true })).join('')}</ul>` : ''}
      ${routines.length ? `<h4>Routines</h4><ul class="tasks">${routines.map((x) => taskRow(x, t, ctx, { hideGoal: true })).join('')}</ul>` : ''}
      <div class="goal-actions">
        <button class="btn small" data-action="addTask" data-goal="${g.id}">+ Step or routine</button>
        <button class="btn small ghost" data-action="breakDown" data-id="${g.id}">Quick break-down</button>
        <span class="grow"></span>
        <button class="btn small ghost" data-action="editGoal" data-id="${g.id}">Edit goal</button>
      </div>
    </div>` : ''}
  </article>`;
}

export default {
  render(ctx) {
    const { data, d } = ctx;
    const s = data.settings;
    ctx.state.openGoals ||= new Set();
    const year = ctx.state.goalYear || s.year;
    const goals = d.goalsForYear(ctx.filter, year);
    const areas = [...s.areas, { key: '', label: 'Other' }];
    const loose = data.tasks.filter((t) => !t.goal_id && visible(t, ctx.filter));

    const head = `<header class="page-head">
      <div><p class="eyebrow">Goals</p><h1>Where you’re headed</h1><p class="lead">${goals.length} active, ${goals.filter((g) => d.goalProgress(g) >= 1).length} achieved. Big goals, broken into small steps.</p></div>
      <div class="page-actions"><button class="btn primary" data-action="addGoal">+ New goal</button></div>
    </header>`;

    if (!goals.length) {
      return head + yearBoard(ctx, goals, year, areas) + empty('No goals yet', 'Start with one goal per life area that matters this year. Then add 3 to 5 small steps to each.', '<button class="btn primary" data-action="addGoal">Add your first goal</button>');
    }

    const groups = areas.map((a) => {
      const list = goals.filter((g) => (g.area || '') === a.key);
      if (!list.length) return '';
      const avg = list.reduce((x, g) => x + d.goalProgress(g), 0) / list.length;
      return `<section class="area" id="area-${esc(a.key || 'other')}">
        <header class="area-head"><h2>${esc(a.label)}</h2><span class="num muted">${pct(avg)}</span></header>
        <div class="goals">${list.map((g) => goalCard(g, ctx)).join('')}</div>
      </section>`;
    }).join('');

    return head + yearBoard(ctx, goals, year, areas) + groups + (loose.length ? `<section class="area">
      <header class="area-head"><h2>Tasks without a goal</h2></header>
      <ul class="tasks card">${loose.map((t) => taskRow(t, isRecurring(t) ? today() : t.due_date || today(), ctx, { showDate: true })).join('')}</ul>
    </section>` : '');
  },
  actions: {
    ...commonActions,
    goalYear(el, ctx) {
      ctx.state.goalYear = (ctx.state.goalYear || ctx.data.settings.year) + Number(el.dataset.d);
      ctx.render();
    },
    openGoal(el, ctx) {
      const id = Number(el.dataset.id);
      ctx.state.openGoals.add(id);
      ctx.render();
      document.getElementById(`goal-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    toggleGoal(el, ctx) {
      const id = Number(el.dataset.id);
      const set = ctx.state.openGoals;
      set.has(id) ? set.delete(id) : set.add(id);
      ctx.render();
    },
    async setGoalValue(el, ctx) {
      await api.update('goals', el.dataset.id, { current_value: Number(el.value) || 0 });
      await ctx.refresh();
      toast('Progress saved');
    },
    // Type several steps at once, one per line.
    breakDown(el, ctx) {
      const g = ctx.d.goal(Number(el.dataset.id));
      openForm({
        title: `Break down: ${g.title}`,
        names: ctx.names,
        values: { owner: g.owner },
        fields: [
          { name: 'lines', label: 'One step per line', type: 'textarea', full: true, required: true, placeholder: 'Compare 3 car models\nBook a test drive\nOpen a car savings fund' },
          { name: 'owner', label: 'Who', type: 'owner' },
          { name: 'start', label: 'First step on', type: 'date', hint: 'Optional. Steps get one week apart from this date.' },
        ],
        submitLabel: 'Add steps',
        onSubmit: async (v) => {
          const lines = v.lines.split('\n').map((x) => x.trim()).filter(Boolean);
          const rows = lines.map((title, i) => {
            const due = v.start ? addDays(v.start, i * 7) : '';
            return { title, owner: v.owner, goal_id: g.id, due_date: due, recurrence: { freq: 'none' } };
          });
          await api.create('tasks', rows);
          ctx.state.openGoals.add(g.id);
          await ctx.refresh();
          toast(`${rows.length} steps added`);
        },
      });
    },
  },
};
