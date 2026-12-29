// Command palette (⌘K): jump to a page, add something, or find an item by name.
import { together } from './who.js';
import { showLook } from './looks.js';
import { medForm } from './check.js';
import { esc, today, toast, showWindow } from './lib.js';
import { icon } from './icons.js';
import { quickSpend } from './spend.js';
import { bodyImport } from './views/health.js';
import { planActions } from './plan.js';
import { taskForm, eventForm, goalForm, habitForm, bookForm, visionForm, mealForm, recipeForm, noteForm, captureForm, catchThought, choreForm, recordForm, bucketForm, tripForm, personForm, giftForm, routineForm, planForm, workoutForm, challengeForm } from './forms.js';

export function openPalette(ctx, pages, { addOnly = false } = {}) {
  document.querySelector('dialog.palette')?.remove();
  const adds = [
    ...(ctx.shows('money') ? [['Log spending', 'wallet', () => quickSpend(ctx)]] : []),
    ['New task', 'check', () => taskForm(ctx, null, { due_date: today() })],
    ['New event', 'calendar', () => eventForm(ctx)],
    ['Catch a thought', 'sparkle', () => captureForm(ctx)],
    ['Plan a meal', 'meal', () => mealForm(ctx)],
    ['New note', 'note', () => noteForm(ctx)],
    ['New goal', 'target', () => goalForm(ctx)],
    ['New habit', 'sprout', () => habitForm(ctx)],
    ['Add a book', 'book', () => bookForm(ctx)],
    ['New chore', 'broom', () => choreForm(ctx)],
    ['Add to the bucket list', 'lantern', () => bucketForm(ctx)],
    ['Add a warranty or document', 'shield', () => recordForm(ctx)],
    ['New trip', 'plane', () => tripForm(ctx)],
    ['New person', 'people', () => personForm(ctx)],
    ...(ctx.data.people.length ? [['New gift idea', 'gift', () => giftForm(ctx)]] : []),
    ['New routine', 'steps', () => routineForm(ctx)],
    ['New training plan', 'dumbbell', () => planForm(ctx)],
    ['Log a workout', 'dumbbell', () => workoutForm(ctx)],
    ['New challenge', 'trophy', () => challengeForm(ctx)],
    ['Add to vision board', 'image', () => visionForm(ctx)],
    ['Add medicine or supplement', 'heart', () => medForm(ctx)],
    ['Import scale results', 'scale', () => { location.hash = '#/health'; bodyImport(ctx); }],
    ['Write today’s journal', 'pen', () => { location.hash = '#/journal'; }],
  ].map(([label, ic, run]) => ({ label, ic, run, group: 'Add' }));
  const plan = ctx.shows('plan');
  const act = [['What now?', 'sparkle', () => planActions.whatNow({ dataset: {} }, ctx)], ...(plan ? [['Pick three for today', 'star', () => planActions.planDay({ dataset: {} }, ctx)], ['Close the day', 'moon', () => planActions.closeDay({ dataset: {} }, ctx)], [together() ? 'Plan the week together' : 'Plan the week', 'calendar', () => planActions.planTheWeek({ dataset: {} }, ctx)]] : [])].map(([label, ic, run]) => ({ label, ic, run, group: 'Do' }));
  const go = pages.map(([key, label, ic]) => ({ label: `Go to ${label}`, ic, run: () => { location.hash = `#/${key}`; }, group: 'Pages' }));
  for (const [key, [name]] of Object.entries(window.look.PALETTES)) act.push({ label: `${name} look`, ic: 'image', run: () => { window.look.choose(key); showLook(); }, group: 'Do' });
  const d = ctx.data;
  const find = [
    ...d.goals.map((g) => ({ label: g.title, hint: 'Goal', ic: 'target', run: () => goalForm(ctx, g) })),
    ...d.tasks.map((t) => ({ label: t.title, hint: 'Task', ic: 'check', run: () => taskForm(ctx, t) })),
    ...d.events.map((e) => ({ label: e.title, hint: 'Event', ic: 'calendar', run: () => eventForm(ctx, e) })),
    ...d.habits.map((h) => ({ label: h.title, hint: 'Habit', ic: 'sprout', run: () => habitForm(ctx, h) })),
    ...(d.books || []).map((b) => ({ label: b.title, hint: 'Book', ic: 'book', run: () => bookForm(ctx, b) })),
    ...d.recipes.map((r) => ({ label: r.title, hint: 'Dish', ic: 'meal', run: () => recipeForm(ctx, r) })),
    ...d.chores.map((c) => ({ label: c.title, text: c.notes, hint: c.kind === 'upkeep' ? 'Upkeep' : 'Chore', ic: 'broom', run: () => choreForm(ctx, c) })),
    ...d.home_records.map((r) => ({ label: r.title, text: `${r.place || ''} ${r.shop || ''}`, hint: r.kind === 'document' ? 'Document' : 'Warranty', ic: 'shield', run: () => recordForm(ctx, r) })),
    ...d.bucket_items.map((b) => ({ label: b.title, text: b.memory, hint: b.done_on ? 'Memory' : 'Bucket list', ic: 'lantern', run: () => bucketForm(ctx, b) })),
    ...d.trips.map((t) => ({ label: t.title, text: t.place, hint: 'Trip', ic: 'plane', run: () => { location.hash = `#/travel/${t.id}`; } })),
    ...d.trip_items.map((i) => ({ label: i.title, text: `${i.place || ''} ${i.code || ''}`, hint: 'Trip plan', ic: 'plane', run: () => { location.hash = `#/travel/${i.trip_id}`; } })),
    ...d.people.map((p) => ({ label: p.name, text: `${p.likes || ''} ${p.notes || ''}`, hint: 'Person', ic: 'people', run: () => { location.hash = `#/people/${p.id}`; } })),
    ...d.gifts.map((g) => ({ label: g.title, hint: 'Gift', ic: 'gift', run: () => giftForm(ctx, g) })),
    ...d.routines.map((r) => ({ label: r.title, hint: 'Routine', ic: 'steps', run: () => routineForm(ctx, r) })),
    ...d.workout_plans.map((p) => ({ label: p.title, hint: 'Training plan', ic: 'dumbbell', run: () => planForm(ctx, p) })),
    ...d.challenges.map((c) => ({ label: c.title, hint: 'Challenge', ic: 'trophy', run: () => challengeForm(ctx, c) })),
    ...d.notes.map((n) => ({ label: n.title || (n.body || '').split('\n')[0], text: n.body, hint: 'Note', ic: 'note', run: () => (n.status === 'inbox' ? (location.hash = '#/notes') : noteForm(ctx, n)) })),
  ].map((x) => ({ ...x, group: 'Items' }));

  const dlg = document.createElement('dialog');
  dlg.className = 'palette';
  dlg.innerHTML = `<div class="pal-box">
    <label class="pal-input">${icon('search', 18)}<input type="text" placeholder="${addOnly ? 'What do you want to add?' : 'Jump to a page, add something, or search…'}" aria-label="Search"><kbd>esc</kbd></label>
    <ul class="pal-list" role="listbox"></ul></div>`;
  document.body.appendChild(dlg);
  const input = dlg.querySelector('input');
  const list = dlg.querySelector('.pal-list');
  let items = [];
  let sel = 0;

  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const pool = addOnly ? adds : q ? [...act, ...adds, ...go, ...find] : [...act, ...adds, ...go];
    items = pool.filter((x) => !q || `${x.label} ${x.text || ''}`.toLowerCase().includes(q)).slice(0, q ? 13 : 60);
    if (q) items.push({ label: `Catch “${input.value.trim()}”`, ic: 'sparkle', group: 'Thought', run: () => catchThought(ctx, text).catch((e) => toast(e.message, 'bad')) });
    const text = input.value.trim();
    sel = Math.min(sel, Math.max(0, items.length - 1));
    let lastGroup = '';
    list.innerHTML = items.length ? items.map((x, i) => {
      const head = x.group !== lastGroup ? `<li class="pal-group">${esc(x.group)}</li>` : '';
      lastGroup = x.group;
      return `${head}<li role="option" class="pal-item ${i === sel ? 'sel' : ''}" data-i="${i}" aria-selected="${i === sel}">${icon(x.ic, 16)}<span>${esc(x.label)}</span>${x.hint ? `<small>${esc(x.hint)}</small>` : ''}</li>`;
    }).join('') : '<li class="pal-empty">Nothing found</li>';
  };
  const close = () => { dlg.close(); dlg.remove(); };
  const run = (i) => { const x = items[i]; if (!x) return; close(); x.run(); };

  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = (sel + 1) % Math.max(1, items.length); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = (sel - 1 + items.length) % Math.max(1, items.length); draw(); e.preventDefault(); }
    if (e.key === 'Enter') { run(sel); e.preventDefault(); }
  });
  list.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) run(Number(li.dataset.i)); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  draw();
  if (addOnly) showWindow(dlg, input); // a list to pick from
  else { dlg.showModal(); input.focus(); } // search: the user came here to type
}
