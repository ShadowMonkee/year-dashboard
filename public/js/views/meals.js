// Meals: plan the week, check the cupboard, and share one grocery list.
import { api, esc, today, addDays, weekStart, parse, MONTHS, DOW, chip, toast, visible, daysBetween, isWebLink } from '../lib.js';
import { icon } from '../icons.js';
import { SECTIONS } from '../grocery.js';
import { commonActions } from '../shared.js';
import { mealForm, recipeForm, groceryForm, SLOTS } from '../forms.js';
import { tonightCard } from '../widgets.js';

const KIND = { leftovers: 'leftovers', out: 'out' };
const viewedWeek = (ctx) => ctx.state.mealWeek || weekStart(today());
const dayName = (date) => DOW[(parse(date).getDay() + 6) % 7];

function weekLabel(ws) {
  const a = parse(ws);
  const b = parse(addDays(ws, 6));
  const same = a.getMonth() === b.getMonth();
  return `${a.getDate()}${same ? '' : ` ${MONTHS[a.getMonth()].slice(0, 3)}`} – ${b.getDate()} ${MONTHS[b.getMonth()].slice(0, 3)}`;
}

function mealItem(m, ctx) {
  return `<button class="ml-meal k-${m.kind}" data-action="editMeal" data-id="${m.id}">
    <b>${esc(ctx.d.mealTitle(m))}</b>
    ${KIND[m.kind] || m.owner !== 'us' ? `<span class="ml-tags">${KIND[m.kind] ? `<i>${KIND[m.kind]}</i>` : ''}${m.owner !== 'us' ? `<i class="who-${m.owner}">${esc(ctx.names[m.owner])}</i>` : ''}</span>` : ''}
  </button>`;
}

function weekCard(ctx, ws) {
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const planned = ctx.data.meals.filter((m) => m.date >= ws && m.date <= days[6] && visible(m, ctx.filter)).length;
  const before = ctx.data.meals.some((m) => m.date >= addDays(ws, -7) && m.date < ws);
  return `<section class="card c12 ml-card">
    <header class="card-head">
      <div><h2>${ws === weekStart(t) ? 'This week' : ws === addDays(weekStart(t), 7) ? 'Next week' : 'Week plan'}</h2><p class="sub">${weekLabel(ws)} · ${planned} meal${planned === 1 ? '' : 's'} planned</p></div>
      <div class="btn-group">
        ${!planned && before ? '<button class="btn small" data-action="copyWeek">Copy the week before</button>' : ''}
        <button class="icon-btn" data-action="mealWeek" data-by="-7" aria-label="Week before">${icon('chevL', 18)}</button>
        ${ws === weekStart(t) ? '' : '<button class="btn small ghost" data-action="mealWeek" data-by="0">This week</button>'}
        <button class="icon-btn" data-action="mealWeek" data-by="7" aria-label="Week after">${icon('chevR', 18)}</button>
      </div>
    </header>
    <div class="ml-week">
      <div class="ml-gutter" aria-hidden="true"><span></span>${SLOTS.map(([, l]) => `<span>${l}</span>`).join('')}</div>
      ${days.map((date) => `<div class="ml-day ${date === t ? 'is-today' : date < t ? 'is-past' : ''}">
        <h3><span>${date === t ? 'Today' : dayName(date)}</span><b>${parse(date).getDate()}</b></h3>
        ${SLOTS.map(([slot, label]) => {
          const meals = ctx.d.mealsOn(date, slot, ctx.filter);
          return `<div class="ml-slot ${meals.length ? '' : 'is-free'}"><span class="ml-slot-name">${label}</span>
            ${meals.map((m) => mealItem(m, ctx)).join('')}
            <button class="ml-add" data-action="addMeal" data-date="${date}" data-slot="${slot}" aria-label="Plan ${label.toLowerCase()} for ${dayName(date)} ${parse(date).getDate()}">${icon('plus', 14)}</button></div>`;
        }).join('')}
      </div>`).join('')}
    </div>
  </section>`;
}

const forMeals = (g, ctx) => g.meals.slice(0, 2).map((m) => `${ctx.d.mealTitle(m)} (${dayName(m.date)})`).join(', ') + (g.meals.length > 2 ? ` +${g.meals.length - 2}` : '');

function cupboardCard(ctx, ws) {
  const { ask, have, meals } = ctx.d.cupboard(ws);
  let body;
  if (ask.length) {
    body = `<ul class="gr-check">${ask.map((g) => `<li>
      <span class="gr-main"><b>${esc(g.title)}${g.qty ? ` <em>${esc(g.qty)}</em>` : ''}</b><small>${esc(forMeals(g, ctx))}</small></span>
      <button class="btn small ghost" data-action="decide" data-key="${esc(g.key)}" data-status="have">Have it</button>
      <button class="btn small" data-action="decide" data-key="${esc(g.key)}" data-status="added">Add to list</button></li>`).join('')}</ul>
      ${ask.length > 1 ? '<button class="btn primary wide mt-s" data-action="decideAll">Add everything to the list</button>' : ''}`;
  } else if (meals) body = '<p class="muted">All checked. Nothing left to ask for this week.</p>';
  else body = '<p class="muted">Plan a dish with ingredients. Each ingredient then shows here, so you can check what is at home.</p>';
  return `<section class="card c6"><header class="card-head"><div><h2>Cupboard check</h2><p class="sub">${ask.length ? `${ask.length} to check for the meals ahead` : 'What the planned meals need'}</p></div></header>
    ${body}
    ${have.length ? `<div class="gr-have"><small>At home. Tap one to check it again.</small><div class="gr-chips">${have.map((g) => `<button class="chip-btn" data-action="recheck" data-ids="${g.checks.join(',')}">${icon('check', 12)} ${esc(g.title)}</button>`).join('')}</div></div>` : ''}
  </section>`;
}

function groceryRow(g) {
  const bought = g.status === 'bought';
  return `<li class="task gr-item ${bought ? 'done' : ''}">
    <button class="tick" data-action="toggleGrocery" data-id="${g.id}" role="checkbox" aria-checked="${bought}" aria-label="${esc(g.title)}"><span></span></button>
    <button class="task-body" data-action="editGrocery" data-id="${g.id}"><span class="task-title">${esc(g.title)}${g.qty ? ` <em>${esc(g.qty)}</em>` : ''}</span>${g.note ? `<span class="task-meta">${esc(g.note)}</span>` : ''}</button></li>`;
}

function groceryCard(ctx) {
  const needed = ctx.d.groceries('needed');
  const bought = ctx.d.groceries('bought');
  const usual = ctx.d.groceries('archived').filter((g) => g.times_bought >= 2).sort((a, b) => b.times_bought - a.times_bought).slice(0, 8);
  return `<section class="card c6 gr-card" id="groceries">
    <header class="card-head"><div><h2>Grocery list</h2><p class="sub">${needed.length ? `${needed.length} to buy` : bought.length ? 'All bought' : 'Shared between your phones'}</p></div>
      ${bought.length ? `<button class="btn small ghost" data-action="clearBought">Clear ${bought.length} bought</button>` : ''}</header>
    <form class="gr-add" data-submit="addGrocery"><input name="title" value="${esc(ctx.state.groceryDraft || '')}" placeholder="Add an item, e.g. 2 l milk" aria-label="Add a grocery item" autocomplete="off" enterkeyhint="done"><button class="icon-btn round" aria-label="Add">${icon('plus', 16)}</button></form>
    ${usual.length ? `<div class="gr-chips">${usual.map((g) => `<button class="chip-btn" data-action="addUsual" data-title="${esc(g.title)}">+ ${esc(g.title)}</button>`).join('')}</div>` : ''}
    ${SECTIONS.map(([key, label]) => {
      const list = needed.filter((g) => (g.section || 'other') === key);
      return list.length ? `<h4>${label}</h4><ul class="tasks">${list.map(groceryRow).join('')}</ul>` : '';
    }).join('')}
    ${bought.length ? `<h4>In the bag</h4><ul class="tasks">${bought.map(groceryRow).join('')}</ul>` : ''}
    ${!needed.length && !bought.length ? '<p class="muted gr-none">The list is empty. Type an item above, or add ingredients from the cupboard check.</p>' : ''}
  </section>`;
}

function dishesCard(ctx) {
  const list = [...ctx.data.recipes].sort((a, b) => a.title.localeCompare(b.title));
  const ago = (id) => {
    const last = ctx.d.lastCooked(id);
    if (!last) return '';
    const n = daysBetween(last, today());
    return n === 0 ? 'on the plan today' : n === 1 ? 'yesterday' : `${n} days ago`;
  };
  return `<section class="card c12">
    <header class="card-head"><div><h2>Your dishes</h2><p class="sub">${list.length ? `${list.length} saved. Tap one to edit it.` : 'Saved on their own when you plan a meal'}</p></div><button class="icon-btn round" data-action="addRecipe" aria-label="New dish">${icon('plus', 16)}</button></header>
    ${list.length ? `<ul class="ml-dishes">${list.map((r) => `<li><button data-action="editRecipe" data-id="${r.id}"><b>${esc(r.title)}</b><small>${[(r.ingredients || []).length ? `${r.ingredients.length} ingredient${r.ingredients.length === 1 ? '' : 's'}` : 'no ingredients yet', r.minutes ? `${r.minutes} min` : '', ago(r.id)].filter(Boolean).join(' · ')}</small></button>${isWebLink(r.link) ? `<a class="icon-btn small" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer" aria-label="Open the recipe">${icon('link', 15)}</a>` : ''}</li>`).join('')}</ul>`
      : '<p class="muted">A dish keeps its ingredients, so the second time takes one tap.</p>'}
  </section>`;
}

const byId = (list, id) => list.find((x) => x.id === Number(id));
const answer = (g, status, ctx) => ({ title: g.title, qty: g.qty, note: forMeals(g, ctx), meal_ids: g.meals.map((m) => m.id), status });

export default {
  render(ctx) {
    const ws = viewedWeek(ctx);
    const needed = ctx.d.groceries('needed').length;
    return `<header class="page-head">
      <div><p class="eyebrow">Meals</p><h1>What are we eating?</h1><p class="lead">Plan a few meals. Check the cupboard once, and the grocery list fills itself.</p></div>
      <div class="page-actions"><button class="btn" data-action="toGroceries">${icon('cart', 16)} Grocery list${needed ? ` · ${needed}` : ''}</button><button class="btn primary" data-action="addMeal">${icon('plus', 15)} Plan a meal</button></div>
    </header>
    <div class="bento">
      ${tonightCard(ctx, 'c12')}
      ${weekCard(ctx, ws)}
      ${cupboardCard(ctx, ws)}
      ${groceryCard(ctx)}
      ${dishesCard(ctx)}
    </div>`;
  },
  mount(root, ctx) {
    // Keep a half-typed item when the page redraws.
    root.querySelector('.gr-add input').addEventListener('input', (e) => { ctx.state.groceryDraft = e.target.value; });
  },
  actions: {
    ...commonActions,
    mealWeek(el, ctx) { const by = Number(el.dataset.by); ctx.state.mealWeek = by ? addDays(viewedWeek(ctx), by) : null; ctx.render(); },
    async copyWeek(el, ctx) {
      const ws = viewedWeek(ctx);
      const rows = ctx.data.meals.filter((m) => m.date >= addDays(ws, -7) && m.date < ws)
        .map(({ date, slot, kind, title, recipe_id, owner }) => ({ date: addDays(date, 7), slot, kind, title, recipe_id, owner }));
      await api.create('meals', rows);
      await ctx.refresh();
      toast(`${rows.length} meals copied`);
    },
    toGroceries() { document.getElementById('groceries').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); },
    addRecipe: (el, ctx) => recipeForm(ctx),
    editRecipe: (el, ctx) => recipeForm(ctx, byId(ctx.data.recipes, el.dataset.id)),
    async decide(el, ctx) {
      const g = ctx.d.cupboard(viewedWeek(ctx)).ask.find((x) => x.key === el.dataset.key);
      if (!g) return;
      await api.decideIngredients(answer(g, el.dataset.status, ctx));
      await ctx.refresh();
    },
    async decideAll(el, ctx) {
      const { ask } = ctx.d.cupboard(viewedWeek(ctx));
      await api.decideIngredients(ask.map((g) => answer(g, 'added', ctx)));
      await ctx.refresh();
      toast(`${ask.length} items on the list`, 'good');
    },
    async recheck(el, ctx) {
      for (const id of el.dataset.ids.split(',')) await api.remove('meal_checks', id);
      await ctx.refresh();
    },
    async addGrocery(form, ctx) {
      const title = form.title.value.trim();
      if (!title) return;
      await api.addGrocery({ title });
      ctx.state.groceryDraft = '';
      await ctx.refresh();
      document.querySelector('.gr-add input')?.focus({ preventScroll: true });
    },
    async addUsual(el, ctx) { await api.addGrocery({ title: el.dataset.title }); await ctx.refresh(); },
    editGrocery: (el, ctx) => groceryForm(ctx, byId(ctx.data.grocery_items, el.dataset.id)),
    async toggleGrocery(el, ctx) {
      const g = byId(ctx.data.grocery_items, el.dataset.id);
      await api.update('grocery_items', g.id, { status: g.status === 'bought' ? 'needed' : 'bought' });
      await ctx.refresh();
    },
    async clearBought(el, ctx) { await api.clearBought(); await ctx.refresh(); },
  },
};
