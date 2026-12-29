// Money for the assistant: what the model may know, what it may suggest, and how a suggestion becomes a card.
// Only for a person with the Money page. Every card still needs a tap, see confirm() in assistant.js.
import { HttpError } from './db.js';
import { savingsPlan, monthInfo, spendCosts, costLeft, paymentRow, moneyMonth, monthRange, inRange, perMonth, monthName, debtNow, toAmount, isFixedCost } from '../public/js/budget.js';
import { today, addDays, money, money0, addMonths } from '../public/js/lib.js';

const S = { type: 'string' };
const N = { type: 'number' };
const tool = (name, description, properties, required = []) => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } });
const no = (text) => { throw new HttpError(422, text); };
const line = (s, n = 60) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const same = (a, b) => line(a).toLowerCase() === line(b).toLowerCase();
const cents = (v) => Math.round(v * 100) / 100;
const EVERY = { week: 'every week', month: 'every month', quarter: 'every 3 months', half: 'every 6 months', year: 'every year' };
const expenses = (data) => data.budget_categories.filter((c) => c.kind === 'expense').sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);

export const MONEY_CALLS = ['log_spending', 'set_budget', 'set_fixed', 'set_debt', 'set_savings_goal', 'add_savings', 'mark_paid', 'salary_in'];
export function moneyTools(data) {
  const names = [...new Set([...expenses(data).map((c) => line(c.name)), ...spendCosts(data).map((x) => line(x.title))])];
  const CAT = { ...S, ...(names.length ? { enum: names } : {}), description: 'What fits best: a category, or a fixed cost that is paid in parts, such as Food for groceries' };
  return [
    tool('log_spending', 'Write down money that was spent, or income that came once', { amount: N, category: CAT, date: { ...S, description: 'today, yesterday, a weekday name, or YYYY-MM-DD. Leave out for today' }, note: { ...S, description: 'Shop or thing, only when the user said it' }, kind: { ...S, enum: ['spending', 'income'] } }, ['amount', 'kind']),
    tool('set_budget', 'Set the monthly budget of a spending category', { category: { ...S, description: 'A name from BUDGETS, or a new name' }, monthly_limit: N }, ['category', 'monthly_limit']),
    tool('set_fixed', 'Add or change an income or a cost that repeats, such as salary, rent, insurance, subscription', { id: { ...S, description: 'Such as R3, only to change one that exists' }, title: S, amount: N, every: { ...S, enum: Object.keys(EVERY) }, kind: { ...S, enum: ['cost', 'income'] }, until: { ...S, description: 'Last day as YYYY-MM-DD, only when it ends' } }, ['title', 'kind']),
    tool('set_debt', 'Add or change a loan, card debt or instalment', { id: { ...S, description: 'Such as D1, only to change one that exists' }, title: S, balance: { ...N, description: 'What is left to pay' }, payment: { ...N, description: 'Per month' }, rate: { ...N, description: 'Interest per year in percent' } }, ['title']),
    tool('set_savings_goal', 'Add or change a goal to save money for', { id: { ...S, description: 'Such as F1, only to change one that exists' }, title: S, target: N, deadline: { ...S, description: 'YYYY-MM-DD, or a month such as august 2027' } }, ['title']),
    tool('add_savings', 'Write down money that the user has put aside for a savings goal', { goal: { ...S, description: 'Such as F1' }, amount: N }, ['goal', 'amount']),
    tool('mark_paid', 'Tick a bill from the list STILL TO PAY as paid', { id: { ...S, description: 'Such as R2 or D1' } }, ['id']),
    tool('salary_in', 'The salary has arrived, or the user tells the balance of the bank account', { salary: { type: 'boolean', description: 'true when the salary arrived' }, balance: { ...N, description: 'Balance of the bank account, only when the user said it' } }, ['salary']),
  ];
}

export const MONEY_JOB = `

# Money
- Ids: R = fixed cost or income, D = debt, F = savings goal, S and P = entry.
- "45 euro groceries", "paid 12 for lunch yesterday", "spent 60 at the pharmacy": log_spending, one call per amount. It is not a grocery list and not a task.
- "I have to pay the gas bill by monday": still to do, so create_task. Only money that is already spent is log_spending.
- Part of a bill, such as one shop for "Food" or one of several subscriptions in "Subscriptions": log_spending with the name of that fixed cost as category. "Paid 13 for Netflix" with only "Subscriptions" in STILL TO PAY: log_spending, category Subscriptions, note Netflix.
- Something that repeats (salary, rent, insurance, subscription): set_fixed. "Netflix is now 15": set_fixed with its id. "I cancelled Netflix": delete_item with its R id.
- "I paid the rent", "rent is done" for something in STILL TO PAY: mark_paid, one call per bill, also when an amount is named. Never log_spending for these. It is already paid: reply CHAT.
- "Salary is in", "my salary came": salary_in with salary true. "I have 2100 in the bank": salary_in with salary false and the balance.
- "Put 200 aside for the trip": add_savings. "Save 3000 for a car by august": set_savings_goal, never create_goal. This holds for "new goal: save ..." too.
- "Set groceries to 400", or "yes" after a suggestion for a budget: set_budget.
- "Delete the last entry": delete_item with the S or P id.
- "Yes, do it" is only about the change that the assistant asked with "Should I". An order to start a task is not a change.
- Write amounts exactly as the user said them. Never invent or add up an amount. An amount is missing: reply CHAT.
- A question about money, such as "can I afford ..." or "how can I save more": reply CHAT.`;

// ---------- What the model gets to know ----------
export function moneyLines(data, t = today()) {
  const info = monthInfo(data, t);
  const p = info.plan;
  const n = Math.round;
  const spending = data.transactions.filter((x) => x.kind === 'expense');
  const now = spending.filter(inRange(info));
  const sum = (rows) => n(rows.reduce((a, x) => a + x.amount, 0));
  // The average of the last 3 whole months, but only months with entries count.
  const months = [1, 2, 3].map((k) => inRange(monthRange(data, addMonths(`${info.key}-01`, -k).slice(0, 7)))).filter((m) => spending.some(m));
  const usual = (id) => (months.length ? sum(spending.filter((x) => x.category_id === id && months.some((m) => m(x)))) / months.length : null);
  const cats = expenses(data).map((c) => ({ c, spent: sum(now.filter((x) => x.category_id === c.id)), usual: usual(c.id) }));
  const ideas = cats.filter((x) => x.c.monthly_limit > 0 && x.usual > 0 && !isFixedCost(x.c, data)).map((x) => {
    const fit = Math.ceil(x.usual / 10) * 10;
    if (x.usual > x.c.monthly_limit * 1.1) return `${line(x.c.name)} usually costs ${n(x.usual)}, more than its budget of ${n(x.c.monthly_limit)}. Raise it to ${fit}, or spend less`;
    if (fit <= x.c.monthly_limit * 0.85) return `${line(x.c.name)} usually costs only ${n(x.usual)}, so lower its budget from ${n(x.c.monthly_limit)} to ${fit}${p.everydayFrom === 'categories' ? `. That gives ${n(x.c.monthly_limit - fit)} more to save each month` : ''}`;
    return null;
  }).filter(Boolean).slice(0, 4);
  const tight = ideas.filter((x) => x.includes('more than its budget'));
  const saving = ideas.filter((x) => !tight.includes(x));
  const missing = [!p.incomes.length && 'income', !p.costs.length && 'fixed costs', !(p.everyday > 0) && 'everyday money'].filter(Boolean);
  const last = [...data.transactions, ...data.payments.filter((x) => x.logged)].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.id - a.id).slice(0, 8);
  const bill = (x) => line(data[x.regular_id ? 'regulars' : 'debts'].find((r) => r.id === (x.regular_id || x.debt_id))?.title);
  const name = (id) => line(data.budget_categories.find((c) => c.id === id)?.name || 'no category');
  return [
    `MONEY, all amounts in ${data.settings.currency}. Use only these numbers.`,
    `MONEY MONTH: ${info.name}, from ${info.start} to ${info.end}. "This month" means these days.${info.ask ? ' The user has not said yet that the salary is in.' : ''}`,
    info.free == null ? 'FREE TO SPEND: unknown, the bank balance is missing.' : `FREE TO SPEND until ${info.end}: ${n(info.free)}${info.balance == null ? ' (from the everyday money, the bank balance is not known)' : ` (in the bank ${n(info.balance)}, minus still to pay ${n(info.toPay)}, minus to put aside ${n(info.savings)}${info.keep ? `, minus kept for yearly costs ${n(info.keep)}` : ''})`}.`,
    info.items.length ? `STILL TO PAY: ${info.items.filter((x) => !x.paid).map((x) => `${x.kind === 'debt' ? 'D' : 'R'}${x.id} "${line(x.title)}" ${n(x.left)}${x.logs ? ` left of ${n(x.amount)}` : ''}${x.due ? ` due ${x.due}` : ''}`).join('; ') || 'nothing, everything is paid'}.${info.items.some((x) => x.paid) ? ` PAID ALREADY: ${info.items.filter((x) => x.paid).map((x) => `"${line(x.title)}"`).join(', ')}.` : ''}` : '',
    missing.length ? `The savings plan is not ready. Still missing: ${missing.join(', ')}. Do not say how much is left to save.`
      : `PLAN per month: income ${n(p.income)}, fixed costs ${n(p.fixed)}, debt payments ${n(p.debt)}, everyday ${n(p.everyday)}, left to save ${n(p.free)}${p.free < 0 ? ' (too much goes out)' : ''}.`,
    p.everyday > 0 ? `EVERYDAY MONEY this month: ${sum(now)} spent of ${n(p.everyday)}, ${n(p.everyday - sum(now))} left.` : '',
    p.incomes.length ? `INCOME: ${p.incomes.map((r) => `R${r.id} "${line(r.title)}" ${n(perMonth(r))} a month`).join('; ')}.` : '',
    p.costs.length ? `FIXED COSTS: ${p.costs.slice(0, 40).map((r) => `R${r.id} "${line(r.title)}" ${n(perMonth(r))} a month`).join('; ')}.` : '',
    p.debts.length ? `DEBTS: ${p.debts.map((x) => `D${x.id} "${line(x.title)}" ${n(x.left)} left, pays ${n(x.payment)} a month, ${!x.left ? 'paid off' : x.end == null ? 'never ends with this payment' : `last payment ${monthName(x.end)}`}`).join('; ')}.` : '',
    p.goals.length ? `SAVINGS GOALS: ${p.goals.map((g) => `F${g.id} "${line(g.fund.name)}" ${n(g.saved)} of ${n(g.fund.target)}${g.fund.deadline ? `, wanted by ${g.fund.deadline}` : ''}, ${g.done ? 'reached' : missing.length ? 'arrival unknown' : `${n(g.share)} this month, ${g.arrives == null ? 'does not arrive with this plan' : `arrives ${monthName(g.arrives)}`}${g.late ? ', LATE' : ''}`}`).join('; ')}.` : 'SAVINGS GOALS: none.',
    !missing.length && p.extra ? `To have every goal on time: ${p.extra} more per month.` : '',
    `BUDGETS: ${cats.map((x) => `"${line(x.c.name)}" ${x.c.monthly_limit ? `${n(x.c.monthly_limit)} a month, ${x.spent} spent, ${n(x.c.monthly_limit - x.spent)} left` : `no budget, ${x.spent} spent`}`).join('; ') || 'none'}.`,
    saving.length ? `IDEAS to save more, from the last ${months.length === 1 ? 'month' : `${months.length} months`}: ${saving.join('; ')}.` : '',
    tight.length ? `BUDGET TOO LOW: ${tight.join('; ')}.` : '',
    last.length ? `LAST ENTRIES: ${last.map((x) => `${x.logged ? 'P' : 'S'}${x.id} ${x.date} ${x.kind === 'income' ? 'income' : 'spent'} ${x.amount} ${x.logged ? bill(x) : name(x.category_id)}${x.note ? ` "${line(x.note, 40)}"` : ''}`).join('; ')}.` : '',
  ].filter(Boolean).join('\n');
}

// Every amount in a text: "45", "39,90", "1.200", "3k".
export function amountsIn(text) {
  const out = [];
  for (const m of String(text).replace(/\d{4}-\d{2}-\d{2}/g, ' ').matchAll(/(\d[\d.,]*\d|\d)\s*(k\b)?/gi)) { const v = toAmount(m[1]) * (m[2] ? 1000 : 1); if (Number.isFinite(v)) out.push(v); }
  return out;
}

// "Can I afford a sofa for 800?" The app works out what that does to the savings goals.
export function whatIf(data, text, t = today()) {
  if (!/\b(afford|buy|spend|cost|costs|cumpar|cumpăr|permit)\b/i.test(text)) return '';
  const cost = Math.max(0, ...amountsIn(text));
  const info = monthInfo(data, t);
  const p = info.plan;
  if (cost < 20 || cost > 999999 || !p.ready) return '';
  const left = info.free ?? 0;
  if (cost <= left) return `IF ${cost} IS SPENT ONCE: the answer is yes. It fits in the money that is free to spend until ${info.end}, which is ${Math.round(left)} now and ${Math.round(left - cost)} after it. The savings goals do not change.`;
  const q = savingsPlan({ ...data, funds: [...data.funds, { id: -1, name: 'x', target: cost, deadline: p.end }] }, t);
  const moved = q.goals.filter((g) => g.id !== -1 && !g.done).map((g) => ({ g, was: p.goals.find((x) => x.id === g.id) })).filter(({ g, was }) => g.arrives !== was.arrives);
  const hurts = p.free <= 0 || moved.some(({ g }) => g.arrives == null || (g.last != null && g.arrives > g.last));
  return `IF ${cost} IS SPENT ONCE: the answer is ${hurts ? 'no, not without a delay' : 'yes, but from the savings'}. It is more than the ${Math.round(left)} that is free to spend until ${info.end}, so it takes savings. ${p.free <= 0 ? 'Nothing is left to save each month, so there is no money for it in the plan.' : moved.length ? moved.map(({ g, was }) => `"${line(g.fund.name)}" ${g.arrives == null ? 'does not arrive any more' : `arrives ${monthName(g.arrives)} instead of ${was.arrives == null ? 'never' : monthName(was.arrives)}${g.last != null && g.arrives > g.last ? ', that is late' : ''}`}`).join('; ') : 'No savings goal arrives later'}.`;
}

// ---------- The cards ----------
// said = the words of the chat. An amount that nobody wrote never gets on a card. Not used at the tap, because the card holds checked values then.
export function planMoney(name, a, { data, repo, toDay, nice, said = null }) {
  const t = today();
  const now = inRange(moneyMonth(data, t));
  const wrote = said == null ? null : [...new Set(amountsIn(said))];
  const amount = (v, { zero = false, need = true } = {}) => {
    if (v == null || v === '') return need ? no('The amount is missing. Write it in digits.') : undefined;
    if (Number(v) < 0) no('I did not understand the amount.');
    let x = typeof v === 'number' ? v : toAmount(String(v).replace(/[^\d.,]/g, ''));
    if (wrote?.length && !wrote.some((w) => Math.abs(w - x) < 0.005)) {
      const digits = (n) => String(n).replace(/\D/g, '').replace(/0+$/, '');
      const near = wrote.filter((w) => digits(w) === digits(x)); // the model read "1.200" as 1.2
      if (near.length !== 1) return need ? no('I am not sure about the amount. Write it in digits, for example “45 groceries”.') : undefined;
      [x] = near;
    }
    x = cents(x);
    if (!Number.isFinite(x) || x < 0 || (!zero && !x) || x > 9999999) no('I did not understand the amount.');
    return x;
  };
  const bits = (...x) => x.filter(Boolean).join(' · ');
  const text = (v) => line(v, 80) || no('The name is missing.');
  // By id, or by name when the model forgot the id.
  const find = (table, letter, id, called, key = 'title') => {
    const m = /^([a-z]?)(\d+)$/i.exec(String(id ?? '').trim());
    if (m && (!m[1] || m[1].toUpperCase() === letter)) { const row = data[table].find((x) => x.id === Number(m[2]) && !x.archived); if (row) return row; no('I could not find that on the Money page.'); }
    const named = data[table].filter((x) => !x.archived && [id, called].some((s) => s && same(x[key], s)));
    return named.length === 1 ? named[0] : null;
  };

  switch (name) {
    case 'log_spending': {
      const income = a.kind === 'income';
      const v = { amount: amount(a.amount), kind: income ? 'income' : 'spending', date: t, note: line(a.note, 120) };
      if (a.date) {
        v.date = toDay(String(a.date).replace(/^last\s+/i, ''));
        // "on monday" means the one that was, not the one to come.
        // The model writes the weekday, or looks up the coming date itself.
        const weekday = /(mon|tues|wednes|thurs|fri|satur|sun)day/i;
        if (v.date > t && v.date <= addDays(t, 7) && (weekday.test(a.date) || weekday.test(said || ''))) v.date = addDays(v.date, -7);
        if (v.date > t) no('That day is still to come. I only write down money that is spent.');
      }
      // A bill with this name comes first: the money must not count as everyday money too.
      const cost = income || !a.category ? null : spendCosts(data, t).find((x) => same(x.title, a.category));
      if (cost) {
        v.category = cost.title;
        if (same(v.note, cost.title)) v.note = '';
        const over = cents(v.amount - cost.left);
        return { args: v, title: `Spent: ${money(v.amount)} for ${cost.title}`, detail: bits(nice(v.date), v.note, now(v) && (cost.ticked ? 'already ticked as paid, so this counts on top' : costLeft({ over: Math.max(0, cents(over + cost.over)), left: Math.max(0, -over) }).replace(/\.$/, ' after this'))), run: () => repo.create('payments', paymentRow(data, cost, v)) };
      }
      const list = data.budget_categories.filter((c) => c.kind === (income ? 'income' : 'expense'));
      const cat = a.category ? list.find((c) => same(c.name, a.category)) || list.find((c) => /^other$/i.test(c.name)) : null;
      if (cat) v.category = cat.name;
      if (cat && same(v.note, cat.name)) v.note = '';
      const spent = cat ? data.transactions.filter((x) => x.kind === 'expense' && x.category_id === cat.id && now(x)).reduce((s, x) => s + x.amount, 0) : 0;
      const left = cat?.monthly_limit && !income && now(v) ? cat.monthly_limit - spent - v.amount : null;
      return { args: v, title: `${income ? 'Income' : 'Spent'}: ${money(v.amount)}${cat ? ` for ${cat.name}` : ''}`, detail: bits(nice(v.date), v.note, !cat && !income && 'no category', left != null && (left >= 0 ? `${money0(left)} left this month after this` : `${money0(-left)} over the budget after this`)),
        run: () => repo.create('transactions', { amount: v.amount, kind: income ? 'income' : 'expense', date: v.date, note: v.note, category_id: cat?.id ?? null }) };
    }
    case 'set_budget': {
      const limit = amount(a.monthly_limit, { zero: true });
      const called = text(a.category);
      const cat = expenses(data).find((c) => same(c.name, called));
      const args = { category: cat?.name || called, monthly_limit: limit };
      if (!cat) return { args, title: `New budget: ${called}`, detail: `${money0(limit)} a month`, run: () => repo.create('budget_categories', { name: called, kind: 'expense', monthly_limit: limit, sort: data.budget_categories.length }) };
      if (cat.monthly_limit === limit) no(`The budget for ${cat.name} is already ${money0(limit)}.`);
      return { args, title: `Budget: ${cat.name}`, detail: `${cat.monthly_limit ? money0(cat.monthly_limit) : 'none'} → ${money0(limit)} a month`, seen: cat.updated_at, run: () => repo.update('budget_categories', cat.id, { monthly_limit: limit }) };
    }
    case 'set_fixed': {
      const x = find('regulars', 'R', a.id, a.title);
      const every = EVERY[a.every] ? a.every : undefined;
      const until = a.until ? toDay(a.until) : undefined;
      if (!x) {
        const v = { title: text(a.title), amount: amount(a.amount), every: every || 'month', kind: a.kind === 'income' ? 'income' : 'cost', ...(until ? { until } : {}) };
        return { args: v, title: `${v.kind === 'income' ? 'New income' : 'New fixed cost'}: ${v.title}`, detail: bits(`${money(v.amount)} ${EVERY[v.every]}`, until && `until ${nice(until)}`), run: () => repo.create('regulars', v) };
      }
      const patch = {};
      const what = [];
      const sum = amount(a.amount, { need: false });
      if (sum && sum !== x.amount) { patch.amount = sum; what.push(`${money(x.amount)} → ${money(sum)}`); }
      if (every && every !== x.every && said != null && new RegExp({ week: 'week', month: 'month', quarter: 'quarter|3 month', half: 'half|6 month', year: 'year|annual' }[every], 'i').test(said)) { patch.every = every; what.push(EVERY[every]); } else if (every && said == null && every !== x.every) { patch.every = every; what.push(EVERY[every]); }
      if (until && until !== x.until) { patch.until = until; what.push(`until ${nice(until)}`); }
      if (a.id && a.title && !same(a.title, x.title)) { patch.title = text(a.title); what.push(`new name: ${patch.title}`); }
      if (!what.length) no(`“${x.title}” is already like that.`);
      return { args: { id: `R${x.id}`, ...patch }, title: `Change: ${x.title}`, detail: bits(...what), seen: x.updated_at, run: () => repo.update('regulars', x.id, patch) };
    }
    case 'set_debt': {
      const x = find('debts', 'D', a.id, a.title);
      const rate = amount(a.rate, { need: false, zero: true });
      if (!x) {
        const v = { title: text(a.title), balance: amount(a.balance), payment: a.payment == null ? no('How much is paid each month for this debt?') : amount(a.payment), rate: rate || 0 };
        return { args: v, title: `New debt: ${v.title}`, detail: bits(`${money0(v.balance)} left`, `${money0(v.payment)} a month`, v.rate && `${v.rate}% interest`), run: () => repo.create('debts', { ...v, balance_date: t }) };
      }
      const left = debtNow(x).left;
      const balance = amount(a.balance, { need: false, zero: true });
      const pay = amount(a.payment, { need: false });
      const patch = {};
      const what = [];
      if (balance != null && balance !== left) { patch.balance = balance; what.push(`${money0(left)} → ${money0(balance)} left`); }
      if (pay && pay !== x.payment) { patch.payment = pay; what.push(`${money0(x.payment)} → ${money0(pay)} a month`); }
      if (rate != null && a.rate != null && rate !== (x.rate || 0)) { patch.rate = rate; what.push(`${rate}% interest`); }
      if (!what.length) no(`“${x.title}” is already like that.`);
      // The new payment counts from today. The payments before stay as they were.
      return { args: { id: `D${x.id}`, ...patch }, title: `Change: ${x.title}`, detail: bits(...what), seen: x.updated_at, run: () => repo.update('debts', x.id, { balance: left, ...patch, balance_date: t }) };
    }
    case 'set_savings_goal': {
      const x = find('funds', 'F', a.id, a.title, 'name');
      const deadline = a.deadline ? toDay(a.deadline) : undefined;
      if (deadline && deadline < t) no('That date has passed.');
      if (!x) {
        const v = { title: text(a.title), target: amount(a.target), ...(deadline ? { deadline } : {}) };
        return { args: v, title: `New savings goal: ${v.title}`, detail: bits(money0(v.target), deadline ? `by ${nice(deadline)}` : 'no date'), run: () => repo.create('funds', { name: v.title, target: v.target, deadline: deadline || '' }) };
      }
      const patch = {};
      const what = [];
      const target = amount(a.target, { need: false });
      if (target && target !== x.target) { patch.target = target; what.push(`${money0(x.target)} → ${money0(target)}`); }
      if (deadline && deadline !== x.deadline) { patch.deadline = deadline; what.push(`${x.deadline ? `${nice(x.deadline)} → ` : 'by '}${nice(deadline)}`); }
      if (a.id && a.title && !same(a.title, x.name)) { patch.name = text(a.title); what.push(`new name: ${patch.name}`); }
      if (!what.length) no(`“${x.name}” is already like that.`);
      const { name: title, ...rest } = patch;
      return { args: { id: `F${x.id}`, ...rest, ...(title ? { title } : {}) }, title: `Change: ${x.name}`, detail: bits(...what), seen: x.updated_at, run: () => repo.update('funds', x.id, patch) };
    }
    case 'add_savings': {
      const x = find('funds', 'F', a.goal, a.goal, 'name') || no('For which savings goal?');
      const v = { goal: `F${x.id}`, amount: amount(a.amount) };
      const saved = data.fund_contributions.filter((c) => c.fund_id === x.id).reduce((s, c) => s + c.amount, 0);
      return { args: v, title: `Saved for ${x.name}: ${money(v.amount)}`, detail: `${money0(saved)} → ${money0(saved + v.amount)} of ${money0(x.target)}`, seen: saved, run: () => repo.create('fund_contributions', { fund_id: x.id, amount: v.amount, date: t }) };
    }
    case 'mark_paid': {
      const info = monthInfo(data, t);
      const m = /^([rd])(\d+)$/i.exec(String(a.id ?? '').trim());
      const x = info.items.find((i) => (m ? i.kind === (/r/i.test(m[1]) ? 'regular' : 'debt') && i.id === Number(m[2]) : same(i.title, a.id))) || no('That is not on the list of this month.');
      if (x.paid) no(`“${x.title}” is already ticked as paid.`);
      return { args: { id: `${x.kind === 'debt' ? 'D' : 'R'}${x.id}` }, title: `Paid: ${x.title}`, detail: bits(money(x.left), info.name), seen: info.key, run: () => repo.create('payments', { month: info.key, [`${x.kind}_id`]: x.id, amount: x.left, date: t }) };
    }
    case 'salary_in': {
      const info = monthInfo(data, t);
      const balance = amount(a.balance, { need: false, zero: true });
      const start = a.salary === true && info.ask;
      if (a.salary === true && !start && balance == null) no(`${info.name} has already started. Tell me your bank balance to update it.`);
      if (!start && balance == null) no('How much is in the bank?');
      const key = start || info.key;
      const row = data.money_months.find((x) => x.month === key);
      const vals = { ...(start ? { start: t } : row ? {} : { start: info.start }), ...(balance != null ? { balance, balance_at: new Date().toISOString() } : {}) };
      return { args: { salary: !!start, ...(balance != null ? { balance } : {}) }, title: start ? `Salary is in: ${monthRange(data, key).name} starts today` : 'Bank balance', detail: balance != null ? `${money0(balance)} in the bank` : 'you can type the bank balance on the Money page', seen: `${key} ${row?.updated_at || ''}`, run: () => (row ? repo.update('money_months', row.id, vals) : repo.create('money_months', { month: key, ...vals })) };
    }
    case 'delete_item': {
      const letter = String(a.id)[0].toUpperCase();
      const [table, kind] = { R: ['regulars', 'fixed cost'], D: ['debts', 'debt'], S: ['transactions', 'entry'], P: ['payments', 'entry'] }[letter];
      const x = data[table].find((r) => r.id === Number(String(a.id).slice(1)) && (letter !== 'P' || r.logged)) || no('I could not find that on the Money page.');
      const what = letter === 'S' ? `${money(x.amount)} ${x.note || data.budget_categories.find((c) => c.id === x.category_id)?.name || ''}`.trim() : letter === 'P' ? `${money(x.amount)} ${x.note || data[x.regular_id ? 'regulars' : 'debts'].find((r) => r.id === (x.regular_id || x.debt_id))?.title || ''}`.trim() : x.title;
      return { args: { id: `${letter}${x.id}` }, danger: true, title: `Delete: ${what}`, detail: bits(x.kind === 'income' ? 'income' : kind, /[SP]/.test(letter) && nice(x.date), letter === 'R' && `${money(x.amount)} ${EVERY[x.every]}`, letter === 'D' && `${money0(debtNow(x).left)} left`), seen: x.updated_at, run: () => repo.remove(table, x.id) };
    }
    default: throw new HttpError(422, 'I cannot do that.');
  }
}
