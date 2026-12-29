// Editors for every kind of item. Any view can open them.
import { PEOPLE, isPerson, together } from './who.js';
import { EVENT_LEADS } from './reminders.js';
import { api, openForm, today, toast, shrinkImage, addDays, daysBetween, fmtDate, isWebLink } from './lib.js';
import { SECTIONS } from './grocery.js';
import { UNITS, nextDue } from './chores.js';
import { paymentRow, EVERY, debtNow, parseRegulars, monthRange, usualStart } from './budget.js';
import { nameKey, PARTS, partNow, parseSteps, stepsOf, stepLine, parseExercises, exercisesOf, exerciseLine } from './rules.js';

const areaOptions = (s) => [['', '—'], ...s.areas.map((a) => [a.key, a.label])];

// after(row) runs once the item is stored, for example to remove the thought it came from.
async function save(table, item, vals, ctx, msg, after) {
  const row = item?.id ? await api.update(table, item.id, vals) : await api.create(table, vals);
  await after?.(row);
  await ctx.refresh();
  if (msg !== false) toast(msg || 'Saved');
  return row;
}
async function del(table, item, ctx) {
  await api.remove(table, item.id);
  await ctx.refresh();
  toast('Deleted');
}

export function goalForm(ctx, goal = null, preset = {}, after) {
  const s = ctx.data.settings;
  openForm({
    title: goal ? 'Edit goal' : 'New goal',
    names: ctx.names,
    values: goal || { year: s.year, kind: 'milestones', owner: ctx.defaultOwner(), ...preset },
    fields: [
      { name: 'title', label: 'Goal', required: true, full: true, placeholder: 'e.g. Buy our first car' },
      { name: 'owner', label: 'Whose goal', type: 'owner' },
      { name: 'area', label: 'Life area', type: 'select', options: areaOptions(s) },
      { name: 'kind', label: 'Track progress by', type: 'select', options: [['milestones', 'Steps (one-off tasks)'], ['number', 'A number (e.g. km, books)'], ...(ctx.shows('money') ? [['fund', 'A savings goal']] : [])] },
      { name: 'target_value', label: 'Target', type: 'number', step: 'any', show: (v) => v.kind === 'number' },
      { name: 'current_value', label: 'Current', type: 'number', step: 'any', show: (v) => v.kind === 'number' },
      { name: 'unit', label: 'Unit', placeholder: 'km, books, kg…', show: (v) => v.kind === 'number' },
      { name: 'fund_id', label: 'Savings goal', type: 'select', options: [['', 'Choose one'], ...ctx.data.funds.map((f) => [f.id, f.name])], show: (v) => v.kind === 'fund', hint: ctx.data.funds.length ? '' : 'Add it on the Money page first.' },
      { name: 'due_date', label: 'Finish by', type: 'date' },
      { name: 'year', label: 'Year', type: 'number', step: 1 },
      { name: 'why', label: 'Why it matters', type: 'textarea', full: true, placeholder: 'The reason you will read on hard days' },
    ],
    onSubmit: (v) => {
      if (v.kind !== 'fund') v.fund_id = null;
      return save('goals', goal, v, ctx, goal ? 'Goal saved' : 'Goal added', after);
    },
    onDelete: goal ? () => del('goals', goal, ctx) : null,
  });
}

export function taskForm(ctx, task = null, preset = {}, after) {
  const base = task ? { ...task, energy: task.energy || 'normal', steps: stepsOf(task).map(stepLine).join('\n'), freq: task.recurrence?.freq || 'none', days: task.recurrence?.days || [] } : { owner: ctx.defaultOwner(), freq: 'none', days: [], energy: 'normal', ...preset };
  openForm({
    title: task ? 'Edit task' : 'New task',
    names: ctx.names,
    values: base,
    fields: [
      { name: 'title', label: 'Task', required: true, full: true, placeholder: 'Small and doable, e.g. Walk 20 minutes' },
      { name: 'owner', label: 'Who', type: 'owner' },
      { name: 'goal_id', label: 'Part of goal', type: 'select', options: [['', 'No goal'], ...ctx.data.goals.filter((g) => !g.archived).map((g) => [g.id, g.title])] },
      { name: 'freq', label: 'Repeats', type: 'select', options: [['none', 'Once'], ['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'On chosen days'], ['monthly', 'Monthly']] },
      { name: 'days', label: 'Days', type: 'days', full: true, show: (v) => v.freq === 'weekly' },
      { name: 'due_date', label: 'Date', type: 'date', hint: 'For repeating tasks this is the start date. Leave empty for “anytime”.' },
      { name: 'end_date', label: 'Stop repeating after', type: 'date', show: (v) => v.freq !== 'none' },
      { name: 'time', label: 'Time', type: 'time' },
      { name: 'minutes', label: 'Takes about (min)', type: 'number', step: 1, min: 0 },
      { name: 'energy', label: 'Energy', type: 'select', options: [['low', 'Little'], ['normal', 'Normal'], ['high', 'A lot']] },
      { name: 'steps', label: 'Small steps, one per line', type: 'textarea', rows: 3, full: true, placeholder: 'Open the letter\nFind the number\nCall 5 min' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => {
      const { freq, days, ...rest } = v;
      rest.steps = parseSteps(rest.steps).map((s) => ({ ...s, done_on: stepsOf(task).find((o) => nameKey(o.title) === nameKey(s.title))?.done_on || null }));
      if (task?.state === 'someday' && rest.due_date) rest.state = 'open'; // it has a day now
      if (freq === 'weekly' && !days.length) throw new Error('Pick at least one day.');
      if (freq !== 'none' && !rest.due_date) rest.due_date = today();
      rest.recurrence = freq === 'weekly' ? { freq, days } : { freq };
      return save('tasks', task, rest, ctx, task ? 'Task saved' : 'Task added', after);
    },
    onDelete: task ? () => del('tasks', task, ctx) : null,
  });
}

export function eventForm(ctx, ev = null, preset = {}, after) {
  openForm({
    title: ev ? 'Edit event' : 'New event',
    names: ctx.names,
    values: ev || { date: today(), owner: ctx.defaultOwner(), category: 'event', recurrence: 'none', ...preset },
    fields: [
      { name: 'title', label: 'What', required: true, full: true, placeholder: 'Dentist, dinner with friends, flight…' },
      { name: 'owner', label: 'For', type: 'owner' },
      { name: 'category', label: 'Type', type: 'select', options: [['appointment', 'Appointment'], ['event', 'Event / plan'], ['birthday', 'Birthday / anniversary'], ['travel', 'Travel'], ['bill', 'Bill / payment'], ['other', 'Other']] },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'start_time', label: 'Starts', type: 'time', hint: 'Empty = all day' },
      { name: 'end_time', label: 'Ends', type: 'time' },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: [['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']] },
      { name: 'until', label: 'Repeat until', type: 'date', show: (v) => v.recurrence !== 'none' },
      { name: 'remind', label: 'Reminder', type: 'select', options: EVENT_LEADS, show: (v) => !!v.start_time },
      { name: 'location', label: 'Where', full: true },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
      { name: 'countdown', label: 'Countdown', type: 'checkbox', checkLabel: 'Count down to this on Today', full: true },
    ],
    onSubmit: (v) => save('events', ev, v, ctx, ev ? 'Event saved' : 'Event added', after),
    onDelete: ev ? () => del('events', ev, ctx) : null,
  });
}

export function habitForm(ctx, habit = null) {
  const s = ctx.data.settings;
  openForm({
    title: habit ? 'Edit habit' : 'New habit',
    names: ctx.names,
    values: habit ? { ...habit, display: habit.display === 'water' } : { owner: ctx.defaultOwner(), kind: 'check', target: 1, days: [1, 2, 3, 4, 5, 6, 7] },
    fields: [
      { name: 'title', label: 'Habit', required: true, full: true, placeholder: 'Drink water, stretch, no sugar…' },
      { name: 'icon', label: 'Emoji (optional)', placeholder: '💧' },
      { name: 'owner', label: 'Who', type: 'owner' },
      { name: 'kind', label: 'Type', type: 'select', options: [['check', 'Done / not done'], ['count', 'Count up to a target']] },
      { name: 'target', label: 'Daily target', type: 'number', step: 'any', min: 1, show: (v) => v.kind === 'count' },
      { name: 'unit', label: 'Unit', placeholder: 'glasses, pages, steps', show: (v) => v.kind === 'count' },
      { name: 'area', label: 'Life area', type: 'select', options: areaOptions(s) },
      { name: 'days', label: 'On these days', type: 'days', full: true },
      { name: 'flower', label: 'Cut of the stone', type: 'select', options: [['', 'Surprise me'], ['daisy', 'Round'], ['tulip', 'Pear'], ['lupine', 'Baguette'], ['bell', 'Emerald cut'], ['poppy', 'Cushion'], ['aster', 'Marquise']] },
      { name: 'color', label: 'Stone', type: 'select', options: [['', 'Surprise me'], ['rose', 'Ruby'], ['sky', 'Sapphire'], ['sage', 'Emerald'], ['lavender', 'Amethyst'], ['sand', 'Topaz'], ['peach', 'Fire opal']] },
      { name: 'display', label: 'Water glass', type: 'checkbox', checkLabel: 'Show as the big water glass on Today', full: true, show: (v) => v.kind === 'count' },
    ],
    onSubmit: (v) => {
      if (!v.days.length) throw new Error('Pick at least one day.');
      if (v.kind === 'check') v.target = 1;
      v.display = v.kind === 'count' && v.display ? 'water' : 'tile';
      return save('habits', habit, v, ctx, habit ? 'Habit saved' : 'Habit added');
    },
    onDelete: habit ? () => del('habits', habit, ctx) : null,
  });
}

export function fundForm(ctx, fund = null, preset = {}, after) {
  openForm({
    title: fund ? 'Edit savings goal' : 'New savings goal',
    names: ctx.names,
    values: fund || { owner: 'us', ...preset },
    fields: [
      { name: 'name', label: 'Name', required: true, full: true, placeholder: 'Car fund, Japan trip, Emergency…' },
      { name: 'target', label: 'Target amount', type: 'money', required: true },
      { name: 'deadline', label: 'By', type: 'date', hint: 'Without a date it gets what the other goals leave over.' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => save('funds', fund, v, ctx, 'Saved', after),
    onDelete: fund ? () => del('funds', fund, ctx) : null,
  });
}

export function contributionForm(ctx, fund, contribution = null) {
  openForm({
    title: contribution ? 'Edit deposit' : `Add to ${fund.name}`,
    names: ctx.names,
    values: contribution || { date: today() },
    fields: [
      { name: 'amount', label: 'Amount (negative to withdraw)', type: 'money', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'note', label: 'Note', full: true },
    ],
    onSubmit: (v) => save('fund_contributions', contribution, { ...v, fund_id: fund.id }, ctx, 'Deposit saved'),
    onDelete: contribution ? () => del('fund_contributions', contribution, ctx) : null,
  });
}

// Several fixed costs or incomes at once, one per line.
export function regularsForm(ctx, kind) {
  const cost = kind !== 'income';
  openForm({
    title: cost ? 'Add fixed costs' : 'Add income',
    submitLabel: 'Add',
    fields: [{ name: 'text', label: 'One per line, with the amount', type: 'textarea', rows: cost ? 8 : 4, full: true, required: true,
      placeholder: cost ? 'Rent 900\nElectricity 85\nInternet 39,90\nCar insurance 480 a year' : 'Salary 2400\nChild benefit 250',
      hint: 'Every month, unless you write “a year”, “a quarter” or “a week”.' }],
    onSubmit: async (v) => {
      const { rows, bad } = parseRegulars(v.text, kind);
      if (bad.length) throw new Error(`I do not understand “${bad[0]}”. Write a name and an amount, for example “Rent 900”.`);
      await api.create('regulars', rows);
      await ctx.refresh();
      toast(`${rows.length} added`, 'good');
    },
  });
}
export function regularForm(ctx, row) {
  openForm({
    title: row.kind === 'income' ? 'Edit income' : 'Edit fixed cost',
    values: row,
    fields: [
      { name: 'title', label: 'Name', required: true, full: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true },
      { name: 'every', label: 'How often', type: 'select', options: EVERY },
      { name: 'date', label: 'Next payment', type: 'date' },
      { name: 'until', label: 'Ends on', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Contract number, notice period…' },
    ],
    onSubmit: (v) => { if (!(v.amount > 0)) throw new Error('The amount must be more than 0.'); return save('regulars', row, v, ctx); },
    onDelete: () => del('regulars', row, ctx),
  });
}
export function debtForm(ctx, debt = null) {
  openForm({
    title: debt ? 'Edit debt' : 'Add a loan, card or instalment',
    values: debt ? { ...debt, balance: debtNow(debt).left, was: debtNow(debt).left } : {},
    fields: [
      { name: 'title', label: 'Name', required: true, full: true, placeholder: 'Car loan, credit card, sofa…' },
      { name: 'balance', label: 'Left to pay today', type: 'money', required: true },
      { name: 'payment', label: 'Payment per month', type: 'money', required: true },
      { name: 'rate', label: 'Interest per year (%)', type: 'number', step: 'any', min: 0, placeholder: '0' },
      { name: 'day', label: 'Day of payment', type: 'number', step: 1, min: 1, max: 31, placeholder: '1' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => {
      if (!(v.balance >= 0) || !(v.payment > 0)) throw new Error('Both amounts must be more than 0.');
      if (v.day && (v.day < 1 || v.day > 31)) throw new Error('The day must be between 1 and 31.');
      // The amount belongs to a day. A change of the name or the day keeps the old starting point.
      // A new payment or interest counts from today, so the amount of today is stored with it.
      const same = debt && v.balance === debtNow(debt).left && v.payment === debt.payment && (v.rate || 0) === (debt.rate || 0);
      return save('debts', debt, { ...v, rate: v.rate || 0, day: v.day || (debt ? debt.day : null), ...(same ? { balance: debt.balance, balance_date: debt.balance_date } : { balance_date: today() }) }, ctx);
    },
    onDelete: debt ? () => del('debts', debt, ctx) : null,
  });
}
// "Salary is in": starts the money month. Without salary it only changes the bank balance.
export function salaryForm(ctx, key, { salary = true } = {}) {
  const row = ctx.data.money_months.find((x) => x.month === key);
  const m = monthRange(ctx.data, key);
  openForm({
    title: salary ? 'Salary is in' : 'Bank balance',
    submitLabel: salary ? `Start ${m.name.split(' ')[0]}` : 'Save',
    values: { start: row?.start || today() },
    fields: [
      { name: 'balance', label: 'Bank balance now', type: 'money', full: true, required: !salary, hint: 'Copy it from your bank app. Payments that you already ticked must be out of it.' },
      ...(salary ? [{ name: 'start', label: 'It came on', type: 'date', required: true, full: true }] : []),
    ],
    onSubmit: async (v) => {
      const start = v.start || m.start;
      if (salary && start > today()) throw new Error('That day is still to come.');
      if (salary && Math.abs(daysBetween(start, usualStart(ctx.data, key))) > 14) throw new Error(`That is too far from your usual payday, ${fmtDate(usualStart(ctx.data, key))}.`);
      const vals = { month: key, start, ...(v.balance != null ? { balance: v.balance, balance_at: new Date().toISOString() } : {}) };
      if (row) await api.update('money_months', row.id, vals); else await api.create('money_months', vals);
      await ctx.refresh();
      toast(salary ? `${m.name.split(' ')[0]} has started` : 'Saved', 'good');
    },
  });
}
export function paydayForm(ctx) {
  openForm({
    title: 'Your payday',
    values: { payday: ctx.data.settings.payday || 1 },
    fields: [{ name: 'payday', label: 'Day of the month', type: 'number', step: 1, min: 1, max: 31, required: true, full: true, hint: 'The money month starts on this day. Type 1 for normal calendar months.' }],
    onSubmit: async (v) => { if (!(v.payday >= 1 && v.payday <= 31)) throw new Error('Type a day from 1 to 31.'); await api.saveSettings({ payday: Math.round(v.payday) }); await ctx.refresh(); toast('Saved'); },
  });
}
export function everydayForm(ctx) {
  openForm({
    title: 'Everyday money',
    values: { everyday: ctx.data.settings.everyday || '' },
    fields: [{ name: 'everyday', label: 'For food, fuel, clothes and fun, per month', type: 'money', required: true, full: true, hint: 'A rough guess is fine. Look at last month in your bank app. If your budgets per category add up to more, the app uses those.' }],
    onSubmit: async (v) => { if (!(v.everyday >= 0)) throw new Error('The amount cannot be negative.'); await api.saveSettings({ everyday: v.everyday }); await ctx.refresh(); toast('Saved'); },
  });
}

// One form for all entries. An entry on a fixed cost or a debt is a row in payments, all others are in transactions.
export function transactionForm(ctx, tx = null, preset = {}) {
  const { data } = ctx;
  const cats = data.budget_categories;
  const was = !tx ? null : 'logged' in tx ? 'payments' : 'transactions';
  const pick = (x) => (x.regular_id ? `r${x.regular_id}` : `d${x.debt_id}`);
  const costs = [...data.regulars.filter((r) => r.kind !== 'income' && (!r.archived || tx?.regular_id === r.id)).map((r) => [`r${r.id}`, `${r.title} (fixed cost)`]),
    ...data.debts.filter((x) => !x.archived || tx?.debt_id === x.id).map((x) => [`d${x.id}`, `${x.title} (debt)`])];
  openForm({
    title: tx ? 'Edit entry' : 'Add income or spending',
    names: ctx.names,
    values: was === 'payments' ? { ...tx, kind: 'expense', category_id: pick(tx) } : tx || { date: today(), kind: 'expense', ...preset },
    fields: [
      { name: 'kind', label: 'Type', type: 'select', options: [['expense', 'Spending'], ['income', 'Income']] },
      { name: 'amount', label: 'Amount', type: 'money', required: true, min: 0 },
      { name: 'category_id', label: 'For', type: 'select', options: [['', 'Uncategorised'], ...costs, ...cats.map((c) => [c.id, `${c.name}${c.kind === 'income' ? ' (income)' : ''}`])] },
      { name: 'date', label: 'Date', type: 'date', required: true },
      ...(data.trips.length ? [{ name: 'trip_id', label: 'For a trip', type: 'select', options: [['', 'No'], ...data.trips.map((t) => [t.id, t.title])] }] : []),
      { name: 'note', label: 'Note', full: true, placeholder: 'The shop, or which subscription' },
    ],
    onSubmit: async (v) => {
      if (v.amount < 0) throw new Error('Use a positive amount. Pick “Income” or “Spending” for the direction.');
      const m = /^([rd])(\d+)$/.exec(v.category_id || '');
      if (m && v.kind === 'income') throw new Error('A fixed cost cannot be income. Pick another line under “For”.');
      if (m && v.trip_id) throw new Error('Spending on a trip needs a normal category, not a fixed cost.');
      const table = m ? 'payments' : 'transactions';
      const row = m ? paymentRow(data, { kind: m[1] === 'r' ? 'regular' : 'debt', id: Number(m[2]) }, v) : v;
      if (!tx || was === table) return save(table, tx, row, ctx);
      await save(table, null, row, ctx); // it moves to the other table: first the new row, then the old one goes
      await api.remove(was, tx.id);
      await ctx.refresh();
    },
    onDelete: tx ? () => del(was, tx, ctx) : null,
  });
}

export function categoryForm(ctx, cat = null) {
  openForm({
    title: cat ? 'Edit category' : 'New budget category',
    names: ctx.names,
    values: cat || { kind: 'expense' },
    fields: [
      { name: 'name', label: 'Name', required: true, full: true, placeholder: 'Groceries, fuel, eating out…', hint: 'Not for rent or bills. Those are fixed costs.' },
      { name: 'kind', label: 'Type', type: 'select', options: [['expense', 'Spending'], ['income', 'Income']] },
      { name: 'monthly_limit', label: 'Monthly budget / expected', type: 'money' },
      { name: 'sort', label: 'Order', type: 'number', step: 1 },
    ],
    onSubmit: (v) => save('budget_categories', cat, v, ctx),
    onDelete: cat ? () => del('budget_categories', cat, ctx) : null,
  });
}

export const SPINES = ['#7a2e3a', '#2f4a6b', '#3d5a4a', '#b0703a', '#5b4a7a', '#8a5a3a', '#2e5560', '#a34a4a', '#6b6f3a', '#c9a24a', '#4a3a5a', '#d8cfc0'];

export function bookForm(ctx, book = null, preset = {}) {
  openForm({
    title: book ? 'Edit book' : 'Add a book',
    names: ctx.names,
    values: book || { owner: ctx.defaultOwner(), status: 'want', ...preset },
    fields: [
      { name: 'title', label: 'Title', required: true, full: true },
      { name: 'author', label: 'Author' },
      { name: 'owner', label: 'Reader', type: 'owner' },
      { name: 'status', label: 'Status', type: 'select', options: [['want', 'Want to read'], ['reading', 'Reading now'], ['done', 'Finished']] },
      { name: 'finished_on', label: 'Finished on', type: 'date', show: (v) => v.status === 'done' },
      { name: 'rating', label: 'Rating', type: 'select', options: [['', '—'], ['5', '★★★★★'], ['4', '★★★★'], ['3', '★★★'], ['2', '★★'], ['1', '★']], show: (v) => v.status === 'done' },
      { name: 'color', label: 'Spine colour', type: 'select', options: [['', 'Surprise me'], ...SPINES.map((c, i) => [c, ['Wine', 'Navy', 'Forest', 'Amber', 'Plum', 'Walnut', 'Teal', 'Brick', 'Olive', 'Mustard', 'Aubergine', 'Linen'][i]])] },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => {
      if (v.status === 'done' && !v.finished_on) v.finished_on = today();
      if (!v.color) v.color = SPINES[Math.floor(Math.random() * SPINES.length)];
      return save('books', book, v, ctx, book ? 'Book saved' : 'Book added');
    },
    onDelete: book ? () => del('books', book, ctx) : null,
  });
}

export function visionForm(ctx, item = null) {
  const s = ctx.data.settings;
  openForm({
    title: item ? 'Edit picture' : 'Add to the vision board',
    names: ctx.names,
    values: item || { owner: ctx.defaultOwner(), year: s.year },
    fields: [
      { name: 'title', label: 'Caption', required: true, full: true, placeholder: 'Lisbon in spring, our own garden…' },
      { name: 'file', label: item?.image ? 'Replace picture (optional)' : 'Picture (optional)', type: 'file', full: true, hint: 'Without a picture, the card gets a painted placeholder.' },
      { name: 'owner', label: 'Whose dream', type: 'owner' },
      { name: 'area', label: 'Life area', type: 'select', options: areaOptions(s) },
    ],
    onSubmit: async (v) => {
      const { file, ...rest } = v;
      if (file) rest.image = (await api.upload(await shrinkImage(file))).url;
      rest.year = item?.year || s.year;
      return save('vision_items', item, rest, ctx, 'Saved to the board');
    },
    onDelete: item ? () => del('vision_items', item, ctx) : null,
  });
}

export const SLOTS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']];
const lines = (text) => String(text || '').split('\n').map((x) => x.trim()).filter(Boolean);
const checkLink = (v) => { if (v.link && !isWebLink(v.link)) v.link = `https://${v.link}`; };

export function mealForm(ctx, meal = null, preset = {}) {
  const dish = meal?.recipe_id ? ctx.d.recipe(meal.recipe_id) : null;
  let filled = dish ? (dish.ingredients || []).join('\n') : ''; // what the form itself put in the ingredients box
  openForm({
    title: meal ? 'Edit meal' : 'Plan a meal',
    names: ctx.names,
    values: meal ? { ...meal, title: ctx.d.mealTitle(meal), ingredients: filled } : { date: today(), slot: 'dinner', kind: 'cook', owner: 'us', ...preset },
    fields: [
      { name: 'title', label: 'What', full: true, placeholder: 'e.g. Lemon pasta', suggest: ctx.data.recipes.map((r) => r.title), hint: 'Pick a dish you have saved, or type a new one.' },
      { name: 'kind', label: 'How', type: 'select', options: [['cook', 'Cook at home'], ['leftovers', 'Leftovers'], ['out', 'Eating out or ordering']] },
      { name: 'owner', label: 'For', type: 'owner' },
      { name: 'date', label: 'Day', type: 'date', required: true },
      { name: 'slot', label: 'Meal', type: 'select', options: SLOTS },
      { name: 'ingredients', label: 'Ingredients, one per line', type: 'textarea', rows: 6, full: true, placeholder: '400 g pasta\n2 lemons\nparmesan', show: (v) => v.kind === 'cook', hint: 'These are saved with the dish, and feed the grocery list.' },
      { name: 'leftovers', label: 'Leftovers', type: 'checkbox', checkLabel: 'Makes lunch for the next day', full: true, show: (v) => v.kind === 'cook' },
      { name: 'notes', label: 'Note for this day', full: true, placeholder: 'Take the dough out at 16:00' },
    ],
    onInput(v, set, changed) {
      if (changed !== 'title') return;
      const text = (ctx.d.recipeByTitle(v.title)?.ingredients || []).join('\n');
      // Only replace text the form filled in itself, never what the person typed.
      if (v.ingredients === filled.trim()) { filled = text; set('ingredients', text); }
    },
    onSubmit: async (v) => {
      const { ingredients, leftovers, ...m } = v;
      if (m.kind === 'cook') {
        if (!m.title) throw new Error('What is required.');
        const list = lines(ingredients);
        const known = ctx.d.recipeByTitle(m.title);
        if (!known) m.recipe_id = (await api.create('recipes', { title: m.title, ingredients: list })).id;
        else {
          m.recipe_id = known.id;
          if (JSON.stringify(known.ingredients || []) !== JSON.stringify(list)) await api.update('recipes', known.id, { ingredients: list });
        }
      } else m.recipe_id = null;
      if (m.kind === 'cook' && leftovers) {
        const next = addDays(m.date, 1);
        if (!ctx.d.mealsOn(next, 'lunch').length) await api.create('meals', { date: next, slot: 'lunch', kind: 'leftovers', title: m.title, owner: m.owner });
      }
      return save('meals', meal, m, ctx, meal ? 'Meal saved' : 'Meal planned');
    },
    onDelete: meal ? () => del('meals', meal, ctx) : null,
  });
}

export function recipeForm(ctx, recipe = null) {
  openForm({
    title: recipe ? 'Edit dish' : 'New dish',
    values: recipe ? { ...recipe, ingredients: (recipe.ingredients || []).join('\n') } : {},
    fields: [
      { name: 'title', label: 'Dish', required: true, full: true },
      { name: 'ingredients', label: 'Ingredients, one per line', type: 'textarea', rows: 7, full: true, placeholder: '400 g pasta\n2 lemons\nparmesan' },
      { name: 'minutes', label: 'Takes about (min)', type: 'number', step: 1, min: 0 },
      { name: 'link', label: 'Recipe link', placeholder: 'https://…' },
      { name: 'notes', label: 'How to make it', type: 'textarea', rows: 5, full: true },
    ],
    onSubmit: (v) => {
      const same = ctx.d.recipeByTitle(v.title);
      if (same && same.id !== recipe?.id) throw new Error('You already have a dish with this name.');
      checkLink(v);
      v.ingredients = lines(v.ingredients);
      return save('recipes', recipe, v, ctx, 'Dish saved');
    },
    onDelete: recipe ? () => del('recipes', recipe, ctx) : null,
  });
}

export function groceryForm(ctx, item) {
  openForm({
    title: 'Edit item',
    values: item,
    fields: [
      { name: 'title', label: 'Item', required: true, full: true },
      { name: 'qty', label: 'How much', placeholder: '2 l, 400 g, 3' },
      { name: 'section', label: 'Part of the shop', type: 'select', options: SECTIONS, hint: 'The app remembers this for next time.' },
      { name: 'note', label: 'Note', full: true },
    ],
    onSubmit: (v) => save('grocery_items', item, v, ctx),
    onDelete: () => del('grocery_items', item, ctx),
  });
}

export function noteForm(ctx, note = null) {
  openForm({
    title: note ? 'Edit note' : 'New note',
    names: ctx.names,
    values: note || { owner: ctx.defaultOwner() },
    fields: [
      { name: 'title', label: 'Title', full: true },
      { name: 'body', label: 'Note', type: 'textarea', rows: 9, full: true },
      { name: 'owner', label: 'Whose', type: 'owner' },
      { name: 'color', label: 'Colour', type: 'select', options: [['', 'Plain'], ['rose', 'Ruby'], ['sky', 'Sapphire'], ['sage', 'Emerald'], ['lavender', 'Amethyst'], ['sand', 'Topaz'], ['peach', 'Fire opal']] },
      { name: 'pinned', label: 'Pin', type: 'checkbox', checkLabel: 'Keep at the top' },
    ],
    onSubmit: (v) => {
      if (!v.title && !v.body) throw new Error('Write a title or a note.');
      return save('notes', note, { ...v, status: 'kept' }, ctx, 'Note saved');
    },
    onDelete: note ? () => del('notes', note, ctx) : null,
  });
}

// ---------- Household ----------
export function choreForm(ctx, chore = null, preset = {}, after) {
  const { names } = ctx;
  openForm({
    title: chore ? 'Edit' : 'New chore',
    names: ctx.names,
    values: chore || { kind: 'chore', every: 1, unit: 'week', repeat: 'done', next_due: today(), share: 'alternate', turn: 'me', ...preset },
    fields: [
      { name: 'title', label: 'What', required: true, full: true, placeholder: 'Vacuum, take the bins out, boiler service…' },
      { name: 'every', label: 'Every', type: 'number', step: 1, min: 1, required: true },
      { name: 'unit', label: 'Days, weeks, months or years', type: 'select', options: UNITS },
      { name: 'next_due', label: 'Next time', type: 'date', required: true },
      { name: 'repeat', label: 'After it is done', type: 'select', options: [['done', 'Count from the day it was done'], ['fixed', 'Keep to the schedule']], hint: 'Keep to the schedule for things like bin day.' },
      ...(together() ? [
        { name: 'share', label: 'Who does it', type: 'select', options: [['alternate', 'We take turns'], ...PEOPLE.map((k) => [k, `Always ${names[k]}`]), ['us', 'Together']], hint: PEOPLE.length > 2 ? `The turns go: ${PEOPLE.map((k) => names[k]).join(', ')}.` : '' },
        { name: 'turn', label: 'Whose turn is next', type: 'select', options: PEOPLE.map((k) => [k, names[k]]), show: (v) => v.share === 'alternate' },
      ] : []),
      { name: 'kind', label: 'Show it under', type: 'select', options: [['chore', 'Chores'], ['upkeep', 'Upkeep (rare, also on the calendar)']] },
      { name: 'minutes', label: 'Takes about (min)', type: 'number', step: 1, min: 0 },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true, placeholder: 'Phone number of the plumber, filter size…' },
    ],
    onSubmit: (v) => {
      if (!(v.every >= 1)) throw new Error('Every must be 1 or more.');
      // A new date starts a new schedule. Without a change, the old schedule stays.
      if (!chore || v.next_due !== chore.next_due || v.every !== chore.every || v.unit !== chore.unit) v.start_date = v.next_due;
      return save('chores', chore, v, ctx, chore ? 'Saved' : 'Added', after);
    },
    onDelete: chore ? () => del('chores', chore, ctx) : null,
  });
}

const REMIND = [[14, '2 weeks before'], [30, '1 month before'], [90, '3 months before'], [180, '6 months before'], [0, 'On the day']];
export function recordForm(ctx, record = null, preset = {}) {
  const kind = record?.kind || preset.kind || 'warranty';
  const paper = kind === 'document';
  const isWarranty = (v) => v.kind === 'warranty';
  openForm({
    title: record ? 'Edit' : paper ? 'New document' : 'New warranty',
    names: ctx.names,
    values: record || { kind, owner: ctx.defaultOwner(), remind_days: paper ? 90 : 30, ...preset },
    fields: [
      { name: 'title', label: 'What', required: true, full: true, placeholder: paper ? 'Passport, car insurance, rental contract…' : 'Washing machine, laptop, sofa…' },
      { name: 'kind', label: 'Type', type: 'select', options: [['warranty', 'Warranty'], ['document', 'Document']] },
      { name: 'owner', label: 'Whose', type: 'owner' },
      { name: 'bought_on', label: 'Bought on', type: 'date', show: isWarranty },
      { name: 'years', label: 'Warranty (years)', type: 'number', step: 'any', min: 0, show: isWarranty, hint: 'Fills in the end date for you.' },
      { name: 'expires_on', label: 'Valid until', type: 'date', hint: 'Leave empty if it never ends.' },
      { name: 'remind_days', label: 'Remind us', type: 'select', options: REMIND },
      { name: 'place', label: 'Where it is', full: true, placeholder: 'Blue folder, top shelf', hint: 'Write where the paper is, not its number. Everyone on your Wi-Fi can open this app.' },
      { name: 'shop', label: 'Shop', show: isWarranty },
      { name: 'price', label: 'Price', type: 'money', show: isWarranty },
      { name: 'file', label: record?.image ? 'Replace receipt photo' : 'Receipt photo', type: 'file', full: true, show: isWarranty },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onInput(v, set, changed) {
      if ((changed === 'years' || changed === 'bought_on') && v.bought_on && v.years > 0) set('expires_on', nextDue({ every: Math.round(v.years * 12), unit: 'month' }, v.bought_on));
    },
    onSubmit: async (v) => {
      const { file, years, ...rest } = v;
      rest.remind_days = Number(rest.remind_days);
      if (file && rest.kind === 'warranty') rest.image = (await api.upload(await shrinkImage(file, 1600))).url;
      return save('home_records', record, rest, ctx);
    },
    onDelete: record ? () => del('home_records', record, ctx) : null,
  });
}

// ---------- Bucket list ----------
export const SIZES = [['evening', 'An evening'], ['day', 'A day'], ['weekend', 'A weekend'], ['big', 'A week or more']];
export function bucketForm(ctx, item = null, preset = {}, after) {
  if (item?.done_on) return bucketDoneForm(ctx, item);
  openForm({
    title: item ? 'Edit wish' : together() ? 'Someday we will…' : 'Someday I will…',
    names: ctx.names,
    values: item || { owner: 'us', size: 'day', ...preset },
    fields: [
      { name: 'title', label: 'What', required: true, full: true, placeholder: 'See the northern lights, take a pottery class…' },
      { name: 'owner', label: 'Whose wish', type: 'owner' },
      { name: 'size', label: 'Time it needs', type: 'select', options: SIZES },
      { name: 'cost', label: 'Rough cost', type: 'money', min: 0 },
      { name: 'link', label: 'Link', placeholder: 'https://…' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => { checkLink(v); return save('bucket_items', item, v, ctx, item ? 'Wish saved' : 'On the list', after); },
    onDelete: item ? () => del('bucket_items', item, ctx) : null,
  });
}
export function bucketDoneForm(ctx, item, after) {
  const trip = item.trip_id ? ctx.d.trip(item.trip_id) : null;
  const day = item.event_id ? ctx.data.events.find((e) => e.id === item.event_id)?.date : trip?.start_date;
  openForm({
    title: item.done_on ? 'Edit memory' : 'You did it!',
    submitLabel: item.done_on ? 'Save' : 'Keep the memory',
    names: ctx.names,
    values: { ...item, done_on: item.done_on || (day && day <= today() ? day : today()) },
    fields: [
      { name: 'title', label: 'What', required: true, full: true },
      { name: 'done_on', label: 'When', type: 'date', required: true },
      { name: 'owner', label: 'Who', type: 'owner' },
      { name: 'memory', label: 'What do you want to remember?', type: 'textarea', rows: 4, full: true, placeholder: 'The rain, the wrong bus, the best soup' },
      { name: 'file', label: item.image ? 'Replace photo' : 'Photo (optional)', type: 'file', full: true },
    ],
    onSubmit: async (v) => {
      const { file, ...rest } = v;
      if (rest.done_on > today()) throw new Error('This date is in the future.');
      if (file) rest.image = (await api.upload(await shrinkImage(file))).url;
      return save('bucket_items', item, rest, ctx, item.done_on ? 'Memory saved' : false, after);
    },
    onDelete: item.done_on ? () => del('bucket_items', item, ctx) : null,
  });
}

// ---------- Travel ----------
export function tripForm(ctx, trip = null, preset = {}, after) {
  openForm({
    title: trip ? 'Edit trip' : 'New trip',
    names: ctx.names,
    values: trip || { owner: 'us', ...preset },
    fields: [
      { name: 'title', label: 'Trip', required: true, full: true, placeholder: 'Lisbon in spring' },
      { name: 'place', label: 'Where', placeholder: 'Lisbon, Portugal' },
      { name: 'owner', label: 'Who goes', type: 'owner' },
      { name: 'start_date', label: 'First day', type: 'date', hint: 'No dates yet? Leave this empty.' },
      { name: 'end_date', label: 'Last day', type: 'date' },
      { name: 'budget', label: 'Budget', type: 'money', min: 0 },
      ...(ctx.shows('money') ? [{ name: 'fund_id', label: 'Savings goal', type: 'select', options: [['', 'None'], ...ctx.data.funds.filter((f) => !f.archived || f.id === trip?.fund_id).map((f) => [f.id, f.name])] }] : []),
      { name: 'file', label: trip?.image ? 'Replace photo' : 'Photo (optional)', type: 'file', full: true },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: async (v) => {
      const { file, ...rest } = v;
      if (rest.end_date && !rest.start_date) throw new Error('Add the first day too.');
      if (rest.end_date && rest.end_date < rest.start_date) throw new Error('The last day is before the first day.');
      if (file) rest.image = (await api.upload(await shrinkImage(file))).url;
      const row = await save('trips', trip, trip ? rest : { ...preset, ...rest }, ctx, trip ? 'Trip saved' : 'Trip added', after);
      if (!trip) location.hash = `#/travel/${row.id}`;
    },
    onDelete: trip ? async () => { await del('trips', trip, ctx); location.hash = '#/travel'; } : null,
  });
}

export const TRIP_KINDS = [['activity', 'Something to do'], ['food', 'Food'], ['flight', 'Flight'], ['train', 'Train or bus'], ['car', 'Car'], ['stay', 'Place to stay'], ['other', 'Other']];
export function tripItemForm(ctx, trip, item = null, preset = {}) {
  openForm({
    title: item ? 'Edit' : 'Add to the trip',
    values: item || { kind: 'activity', booking: 'none', ...preset },
    fields: [
      { name: 'title', label: 'What', required: true, full: true, placeholder: 'Flight to Lisbon, Hotel Aurora, tram 28…' },
      { name: 'kind', label: 'Type', type: 'select', options: TRIP_KINDS },
      { name: 'booking', label: 'Booking', type: 'select', options: [['none', 'Not needed'], ['todo', 'Still to book'], ['booked', 'Booked']] },
      { name: 'date', label: 'Day', type: 'date', hint: 'Empty = an idea without a day.' },
      { name: 'time', label: 'Time', type: 'time' },
      { name: 'end_date', label: 'Check-out', type: 'date', show: (v) => v.kind === 'stay' },
      { name: 'cost', label: 'Cost', type: 'money', min: 0 },
      { name: 'code', label: 'Booking code', show: (v) => v.booking === 'booked', hint: 'Everyone on your Wi-Fi can open this app.' },
      { name: 'place', label: 'Address or place', full: true },
      { name: 'link', label: 'Link', placeholder: 'https://…', full: true },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => {
      checkLink(v);
      if (v.kind !== 'stay') v.end_date = null;
      if (v.end_date && (!v.date || v.end_date <= v.date)) throw new Error('Check-out must be after check-in.');
      return save('trip_items', item, { ...v, trip_id: trip.id }, ctx);
    },
    onDelete: item ? () => del('trip_items', item, ctx) : null,
  });
}

// ---------- People ----------
export const CIRCLES = [['family', 'Family'], ['friends', 'Friends'], ['other', 'Others']];
export function personForm(ctx, person = null, preset = {}) {
  const base = person || { owner: 'us', circle: 'friends', give_gift: true, keep_days: 0, year_known: true, ...preset };
  openForm({
    title: person ? 'Edit person' : 'New person',
    names: ctx.names,
    values: { ...base, no_year: !base.year_known },
    fields: [
      { name: 'name', label: 'Name', required: true, full: true },
      { name: 'circle', label: 'Group', type: 'select', options: CIRCLES },
      { name: 'owner', label: 'Whose contact', type: 'owner' },
      { name: 'birthday', label: 'Birthday', type: 'date' },
      { name: 'no_year', label: 'Year', type: 'checkbox', checkLabel: 'I do not know the year' },
      { name: 'give_gift', label: 'Gift', type: 'checkbox', checkLabel: 'Remind us of a birthday gift' },
      { name: 'keep_days', label: 'Stay in touch', type: 'select', options: [[0, 'No reminder'], [7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every month'], [90, 'Every 3 months'], [180, 'Twice a year']] },
      { name: 'phone', label: 'Phone', type: 'tel' },
      { name: 'likes', label: 'Good to know', type: 'textarea', full: true, placeholder: 'Likes tulips, shoe size 38, no nuts' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: async (v) => {
      const { no_year, ...rest } = v;
      rest.year_known = !no_year;
      rest.keep_days = Number(rest.keep_days);
      if (rest.birthday && rest.year_known && rest.birthday > today()) throw new Error('This birthday is in the future. Check the year, or tick “I do not know the year”.');
      const row = await save('people', person, person ? rest : { ...preset, ...rest }, ctx, person ? 'Saved' : 'Added');
      if (!person) location.hash = `#/people/${row.id}`;
    },
    onDelete: person ? async () => { await del('people', person, ctx); location.hash = '#/people'; } : null,
  });
}
export function giftForm(ctx, gift = null, preset = {}, after) {
  openForm({
    title: gift ? 'Edit gift' : 'New gift idea',
    values: gift || { status: 'idea', ...preset },
    fields: [
      { name: 'title', label: 'Gift', required: true, full: true },
      { name: 'person_id', label: 'For', type: 'select', required: true, options: [['', 'Choose a person'], ...ctx.d.people().map((p) => [p.id, p.name])] },
      { name: 'status', label: 'Status', type: 'select', options: [['idea', 'An idea'], ['bought', 'Bought'], ['given', 'Given']] },
      { name: 'given_on', label: 'Given on', type: 'date', show: (v) => v.status === 'given' },
      { name: 'cost', label: 'Price', type: 'money', min: 0 },
      { name: 'link', label: 'Link', placeholder: 'https://…', full: true },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => {
      checkLink(v);
      if (v.status !== 'given') v.given_on = null;
      else if (!v.given_on) v.given_on = today();
      return save('gifts', gift, v, ctx, gift ? 'Saved' : 'Gift idea saved', after);
    },
    onDelete: gift ? () => del('gifts', gift, ctx) : null,
  });
}
export function talkForm(ctx, talk) {
  openForm({
    title: 'Edit',
    names: ctx.names,
    values: talk,
    fields: [
      { name: 'date', label: 'When', type: 'date', required: true },
      { name: 'owner', label: 'Who talked', type: 'owner' },
      { name: 'note', label: 'What it was about', type: 'textarea', full: true },
    ],
    onSubmit: (v) => save('person_talks', talk, v, ctx),
    onDelete: () => del('person_talks', talk, ctx),
  });
}

// ---------- Routines, workouts and challenges ----------
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
export function routineForm(ctx, routine = null, preset = {}) {
  openForm({
    title: routine ? 'Edit routine' : 'New routine',
    names: ctx.names,
    values: { owner: ctx.defaultOwner(), part: partNow(), days: ALL_DAYS, ...preset, ...routine, steps: stepsOf(routine || preset).map(stepLine).join('\n') },
    fields: [
      { name: 'title', label: 'Name', required: true, full: true, placeholder: 'Slow morning' },
      { name: 'owner', label: 'Whose', type: 'owner', hint: `With “${ctx.names.us}” it is one shared list.` },
      { name: 'part', label: 'When', type: 'select', options: PARTS },
      { name: 'steps', label: 'Steps in order, one per line', type: 'textarea', rows: 7, full: true, required: true, placeholder: 'Drink a glass of water\nMake the bed\nStretch 5 min', hint: 'Add minutes at the end, and the step gets a timer.' },
      { name: 'days', label: 'On these days', type: 'days', full: true },
    ],
    onSubmit: (v) => {
      if (!v.days.length) throw new Error('Pick at least one day.');
      return save('routines', routine, { ...v, steps: parseSteps(v.steps) }, ctx, routine ? 'Routine saved' : 'Routine added');
    },
    onDelete: routine ? () => del('routines', routine, ctx) : null,
  });
}
export function planForm(ctx, plan = null, preset = {}) {
  openForm({
    title: plan ? 'Edit plan' : 'New training plan',
    names: ctx.names,
    values: { owner: ctx.defaultOwner(), days: [], ...preset, ...plan, exercises: exercisesOf(plan || preset).map(exerciseLine).join('\n') },
    fields: [
      { name: 'title', label: 'Name', required: true, full: true, placeholder: 'Full body' },
      { name: 'owner', label: 'Who trains', type: 'owner', full: true, hint: 'Each person keeps their own weights, also in a shared plan.' },
      { name: 'exercises', label: 'Exercises in order, one per line', type: 'textarea', rows: 7, full: true, required: true, placeholder: 'Squat 3x8 40 kg\nPush-ups 3x12\nPlank 3x30 s\nRun 5 km', hint: '3x8 means 3 sets of 8. Weight, seconds, minutes and km also work.' },
      { name: 'days', label: 'Training days', type: 'days', full: true, hint: 'Leave empty to train when you want.' },
    ],
    onSubmit: (v) => save('workout_plans', plan, { ...v, exercises: parseExercises(v.exercises) }, ctx, plan ? 'Plan saved' : 'Plan added'),
    onDelete: plan ? () => del('workout_plans', plan, ctx) : null,
  });
}
// Log a workout after the fact, or edit the details of one.
export function workoutForm(ctx, workout = null) {
  const f = ctx.filter;
  openForm({
    title: workout ? 'Edit workout' : 'Log a workout',
    names: ctx.names,
    values: workout || { owner: isPerson(f) ? f : ctx.user, date: today() },
    fields: [
      { name: 'title', label: 'What', required: true, full: true, placeholder: 'Swimming, yoga class, long walk…', suggest: [...new Set([...ctx.data.workout_plans, ...ctx.data.workouts].map((x) => x.title))] },
      ...(together() ? [{ name: 'owner', label: 'Who', type: 'select', options: PEOPLE.map((k) => [k, ctx.names[k]]) }] : []),
      { name: 'date', label: 'Day', type: 'date', required: true },
      ...(workout?.status === 'open' ? [] : [{ name: 'minutes', label: 'Minutes', type: 'number', step: 1, min: 0 }]),
      ...(workout ? [] : [{ name: 'sets', label: 'Exercises (optional), one per line', type: 'textarea', rows: 4, full: true, placeholder: 'Run 5 km 30 min\nSquat 3x8 40 kg' }]),
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSubmit: async (v) => {
      const { sets, ...rest } = v;
      if (rest.date > today()) throw new Error('This day is in the future.');
      if (rest.minutes != null && !(rest.minutes >= 0)) throw new Error('Minutes must be 0 or more.');
      rest.owner ??= workout?.owner || ctx.user;
      if (workout) return save('workouts', workout, rest, ctx, 'Workout saved');
      const list = parseExercises(sets).flatMap((x, pos) => Array.from({ length: x.sets }, () => ({ exercise: x.title, kind: x.kind, pos, reps: x.reps, kg: x.kg, secs: x.secs, km: x.km, done: true })));
      return save('workouts', null, { ...rest, status: 'done' }, ctx, 'Workout logged', (row) => (list.length ? api.create('workout_sets', list.map((s) => ({ ...s, workout_id: row.id }))) : null));
    },
    onDelete: workout ? async () => { location.hash = '#/workouts'; await del('workouts', workout, ctx); } : null,
  });
}
export function renameExerciseForm(ctx, from, after) {
  openForm({
    title: 'Rename exercise',
    values: { to: from },
    fields: [{ name: 'to', label: 'Name', required: true, full: true, hint: 'Changes every workout and plan. If the new name exists, the two histories join.' }],
    onSubmit: async (v) => { await api.renameExercise(from, v.to); after?.(v.to); await ctx.refresh(); toast('Renamed'); },
  });
}
export function challengeForm(ctx, challenge = null, preset = {}) {
  openForm({
    title: challenge ? 'Edit challenge' : 'New challenge',
    names: ctx.names,
    values: challenge || { owner: 'us', start_date: today(), days: 30, skips: 0, ...preset },
    fields: [
      { name: 'title', label: 'What do you do each day?', required: true, full: true, placeholder: 'No sugar, 10,000 steps, read 10 pages…' },
      { name: 'owner', label: 'Who joins', type: 'owner', full: true, hint: `With “${ctx.names.us}” each person marks their own days.` },
      { name: 'start_date', label: 'First day', type: 'date', required: true },
      { name: 'days', label: 'How many days', type: 'number', step: 1, min: 1, required: true },
      { name: 'skips', label: 'Days you may miss', type: 'number', step: 1, min: 0, hint: '0 = every day counts.' },
      { name: 'reward', label: 'Reward', placeholder: 'Dinner at the Thai place' },
      { name: 'notes', label: 'Rules or notes', type: 'textarea', full: true },
    ],
    onSubmit: (v) => {
      if (!Number.isInteger(v.days) || v.days < 1 || v.days > 366) throw new Error('Choose between 1 and 366 days.');
      v.skips ??= 0;
      if (!Number.isInteger(v.skips) || v.skips < 0 || v.skips >= v.days) throw new Error('The days you may miss must be fewer than the days of the challenge.');
      return save('challenges', challenge, v, ctx, challenge ? 'Challenge saved' : 'Challenge added');
    },
    onDelete: challenge ? () => del('challenges', challenge, ctx) : null,
  });
}

// Catch a thought from any page. It waits in the Notes inbox.
export async function catchThought(ctx, text, owner = ctx.defaultOwner()) {
  const body = String(text || '').trim();
  if (!body) return false;
  await api.create('notes', { body, owner, status: 'inbox' });
  await ctx.refresh();
  toast('Caught. Sort it later in Notes.', 'good');
  return true;
}
export function captureForm(ctx) {
  openForm({
    title: 'Catch a thought',
    submitLabel: 'Catch it',
    names: ctx.names,
    values: { owner: ctx.defaultOwner() },
    fields: [
      { name: 'body', label: 'What is on your mind?', type: 'textarea', rows: 4, full: true, required: true, placeholder: 'Sort it later' },
      { name: 'owner', label: 'Whose', type: 'owner' },
    ],
    onSubmit: (v) => catchThought(ctx, v.body, v.owner),
  });
}
