// Money: the savings plan first, then fixed costs, debts, budget and entries. Everything is shared: one pot.
import { confirmBox, fmtShort, esc, today, addMonths, fmtMonth, fmtDate, MONTHS, parse, money, money0, bar, ring, empty, api, toast } from '../lib.js';
import { commonActions } from '../shared.js';
import { icon } from '../icons.js';
import { monthInfo, monthRange, moneyMonth, inRange, paydayOf, savingsPlan, countedTwice, perMonth, nextDue, monthName, lastDay, EVERY } from '../budget.js';
import { quickSpend } from '../spend.js';
import { tipAttr } from '../chart-tip.js';
import { ONLY } from '../nav.js';
import { fundForm, contributionForm, transactionForm, categoryForm, regularsForm, regularForm, debtForm, everydayForm, salaryForm, paydayForm } from '../forms.js';

// Only everyday spending. Rent, bills and subscriptions are fixed costs, and would count twice here.
const STARTER_CATEGORIES = [
  ['Groceries', 'expense', 0],
  ['Transport', 'expense', 0], ['Eating out', 'expense', 0], ['Health', 'expense', 0], ['Fun & hobbies', 'expense', 0],
  ['Clothes', 'expense', 0], ['Gifts', 'expense', 0], ['Other', 'expense', 0],
];

function monthTotals(ctx, ym) {
  const tx = ctx.data.transactions.filter(inRange(monthRange(ctx.data, ym)));
  const logs = ctx.data.payments.filter((x) => x.logged).filter(inRange(monthRange(ctx.data, ym)));
  const income = tx.filter((t) => t.kind === 'income').reduce((a, t) => a + t.amount, 0);
  const spent = tx.filter((t) => t.kind === 'expense').reduce((a, t) => a + t.amount, 0);
  return { tx, logs, income, spent, out: spent + logs.reduce((a, x) => a + x.amount, 0) };
}

function chart(ctx, anchor) {
  const months = Array.from({ length: 6 }, (_, i) => addMonths(anchor, i - 5));
  const vals = months.map((m) => monthTotals(ctx, m.slice(0, 7)));
  const max = Math.max(1, ...vals.flatMap((v) => [v.income, v.out]));
  const W = 520, H = 170, pad = 24, gw = (W - pad) / 6, bw = Math.min(22, gw / 3);
  const bars = vals.map((v, i) => {
    const x = pad + i * gw + gw / 2;
    const hi = (v.income / max) * (H - 40);
    const hs = (v.out / max) * (H - 40);
    const label = MONTHS[parse(months[i]).getMonth()].slice(0, 3);
    return `<g ${tipAttr({ d: fmtMonth(months[i]), rows: [['Income', money(v.income), 'l-income'], ['Spending', money(v.out), 'l-spent']] }, esc)}><rect class="c-hit" x="${x - gw / 2 + 2}" y="0" width="${gw - 4}" height="${H}" rx="8"/><rect x="${x - bw - 2}" y="${H - 20 - hi}" width="${bw}" height="${hi}" rx="3" class="c-income"/>
      <rect x="${x + 2}" y="${H - 20 - hs}" width="${bw}" height="${hs}" rx="3" class="c-spent"/>
      <text x="${x}" y="${H - 4}" text-anchor="middle" class="axis">${label}</text></g>`;
  }).join('');
  return `<svg class="chart" data-chart="bars" tabindex="0" viewBox="0 0 ${W} ${H}" role="group" aria-label="Income and spending, last 6 months">
    <line x1="${pad}" x2="${W}" y1="${H - 20}" y2="${H - 20}" class="baseline"/>${bars}</svg>
    <div class="legend"><span class="lg l-income">Income</span><span class="lg l-spent">Spending</span></div>`;
}

const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
const span = (n) => (n >= 24 ? `${Math.floor(n / 12)} years${n % 12 ? ` ${n % 12} mo` : ''}` : `${n} month${n === 1 ? '' : 's'}`);

// Until there is an income, the page is a short list of first steps.
function setup(p) {
  const steps = [
    ['Your income', 'Salaries and anything else that comes every month.', 'addIncome', p.incomes.length],
    ['Fixed costs', 'Rent, power, insurance, subscriptions. Type them all at once.', 'addCosts', p.costs.length],
    ['Debts', 'Loans, cards, instalments. Skip this if there are none.', 'addDebt', p.debts.length],
    ['Everyday money', 'One rough number for food, fuel and fun.', 'editEveryday', p.everyday > 0],
    ['A savings goal', 'A name, an amount and a date.', 'addFund', p.goals.length],
  ];
  const next = steps.findIndex((x) => !x[3]);
  return `<section class="card mo-setup"><h2>Set up the savings plan</h2><p class="muted">About 10 minutes. Rough numbers are fine, you can change them later.</p>
    <ol>${steps.map(([t, text, action, done], i) => `<li class="${done ? 'is-done' : ''}"><i>${done ? icon('check', 15) : i + 1}</i><span><b>${t}</b><small>${text}</small></span><button class="btn small ${i === next ? 'primary' : ''}" data-action="${action}">${done ? (action === 'editEveryday' ? 'Change' : 'Add more') : 'Add'}</button></li>`).join('')}</ol></section>`;
}

function twice(data) {
  const list = countedTwice(data);
  if (!list.length) return '';
  return `<section class="card mo-twice"><div class="mo-aside"><span><b>${list.length === 1 ? 'One budget is really a fixed cost' : `${list.length} budgets are really fixed costs`}</b><small>${list.map((c) => `${esc(c.name)} ${money0(c.amount)}`).join(', ')}. Move ${list.length === 1 ? 'it' : 'them'}, so nothing counts twice.</small></span><button class="btn primary" data-action="moveFixed">Move to fixed costs</button></div></section>`;
}

const dayOf = (s) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()]}`;
const short = (s) => `${parse(s).getDate()} ${MONTHS[parse(s).getMonth()].slice(0, 3)}`;
export const monthLabel = (m) => m.name.split(' ')[0];

// The money month: what is left to pay, and the one number until the next salary.
function paydayCard(i) {
  // The first time, the old month has no ticks yet. A list of bills that were paid long ago does not help.
  const quiet = i.early && !i.row && !i.items.some((x) => x.paid);
  const need = !i.items.length && i.balance == null && i.free == null;
  const lines = i.balance == null ? [] : [['In the bank', i.balance], ['Still to pay', -i.toPay], ['To put aside', -i.savings], ['Kept for yearly costs', -i.keep]].filter(([, v], k) => !k || v);
  const open = i.items.filter((x) => !x.paid);
  const done = i.items.length - open.length;
  return `<section class="card pd" id="mo-month">
    <div class="pd-top"><div>
      <p class="eyebrow">${esc(monthLabel(i))} · ${short(i.start)} to ${short(i.end)} <button class="link" data-action="changePayday">Change</button></p>
      ${i.free == null ? `<p class="pd-none">${need ? 'Add your fixed costs below, then this shows what is free to spend.' : 'Type your bank balance to see what is free to spend.'}</p>`
        : `<p class="mo-big ${i.free < 0 ? 'neg' : ''}">${money0(Math.abs(i.free))}</p><p class="pd-until">${i.free < 0 ? 'missing' : 'free to spend'} until ${dayOf(i.end)}</p>`}</div>
      ${lines.length ? `<ul class="pd-sum">${lines.map(([l, v], k) => `<li><span>${l}</span><b class="num">${k ? '− ' : ''}${money0(k ? -v : v)}</b></li>`).join('')}</ul>` : i.free == null ? '' : '<p class="muted pd-hint">This is your everyday money minus the spending you logged. Your bank balance makes it exact.</p>'}
    </div>
    <div class="row-gap wrap pd-act">${i.ask ? `<button class="btn ${i.early && i.row ? '' : 'primary'}" data-action="salaryIn" data-month="${i.ask}">${i.early ? 'Salary is already in' : 'Salary is in'}</button>` : ''}
      ${i.ask && !i.early ? '' : `<button class="btn" data-action="setBalance" data-month="${i.key}">${i.balance == null ? 'Type my bank balance' : 'Update the balance'}</button>`}</div>
    ${i.items.length && !quiet ? `<h3 class="pd-head">${open.length ? `Still to pay <span>${money0(i.toPay)}</span>` : 'Everything is paid'}</h3>
    <ul class="tasks pd-list">${i.items.map((x) => `<li class="task ${x.paid ? 'done' : ''}"><button class="tick" data-action="tickPaid" data-kind="${x.kind}" data-id="${x.id}" role="checkbox" aria-checked="${x.paid}" aria-label="${esc(x.title)} paid"><span></span></button><span class="task-body"><span class="task-title">${esc(x.title)}</span>${x.due && !x.paid || x.logs ? `<small>${[x.logs && `${money0(x.given)} of ${money0(x.amount)} paid`, x.due && !x.paid && `due ${short(x.due)}`].filter(Boolean).join(' · ')}</small>` : ''}</span><b class="num">${money0(x.paid ? x.given : x.left)}</b></li>`).join('')}</ul>${done && open.length ? `<p class="muted pd-hint">${done} of ${i.items.length} paid</p>` : ''}` : ''}
  </section>`;
}

function verdict(p) {
  if (p.free <= 0) return `<p class="mo-say is-bad"><b>${p.free < 0 ? `Each month ${money0(-p.free)} is missing.` : 'Nothing is left to save.'}</b> Start with the largest fixed cost, or lower the everyday money.</p>`;
  const open = p.goals.filter((g) => !g.done);
  if (!open.length) return p.goals.length ? '<p class="mo-say is-good"><b>Every goal is reached.</b> Time for a new one.</p>' : '<p class="mo-say"><b>What is it for?</b> Add a savings goal, and the app splits this amount.</p>';
  const spare = p.spare >= 1 ? ` ${money0(p.spare)} of this month has no goal yet.` : '';
  const past = open.filter((g) => g.past);
  if (p.behind.length) return `<p class="mo-say is-bad"><b>${p.behind.length === 1 ? `${esc(p.behind[0].fund.name)} arrives late.` : `${p.behind.length} goals arrive late.`}</b> ${p.extra ? `${money0(p.extra)} more a month puts ${p.behind.length === 1 ? 'it' : 'them'} on time. Or choose a later date below.` : ''}</p>`;
  if (past.length) return `<p class="mo-say is-bad"><b>The date of ${esc(past[0].fund.name)} has passed.</b> Choose a new date below.</p>`;
  return `<p class="mo-say is-good"><b>${open.length === 1 ? 'Your goal arrives' : open.some((g) => g.last == null) ? 'Every goal with a date arrives' : `All ${open.length} goals arrive`} on time.</b>${spare}</p>`;
}

function planCard(p) {
  const parts = [['fix', 'Fixed costs', p.fixed, 'toCosts'], ['debt', 'Debts', p.debt, 'toDebts'], ['day', 'Everyday', p.everyday, 'editEveryday'], ['save', 'Left to save', Math.max(0, p.free), '']];
  const total = Math.max(p.income, p.fixed + p.debt + p.everyday, 1);
  return `<section class="card mo-plan">
    <p class="eyebrow">You can save each month</p>
    <p class="mo-big ${p.free < 0 ? 'neg' : ''}">${money0(p.free)}</p>
    ${verdict(p)}
    <div class="mo-bar" role="img" aria-label="${parts.map(([, l, v]) => `${l} ${money0(v)}`).join(', ')}">${parts.filter((x) => x[2] > 0).map(([k, , v]) => `<i class="mo-${k}" style="flex:${(v / total).toFixed(4)}"></i>`).join('')}</div>
    <ul class="mo-legend"><li><button data-action="toIncome"><span>Income</span><b>${money0(p.income)}</b></button></li>
      ${parts.slice(0, 3).filter(([k, , v]) => v > 0 || k !== 'debt').map(([k, l, v, a]) => `<li><button data-action="${a}"><i class="mo-${k}"></i><span>${l}</span><b>${v ? `− ${money0(v)}` : 'Add'}</b></button></li>`).join('')}</ul>
  </section>`;
}

function goalCard(g) {
  const f = g.fund;
  const when = g.done ? 'Goal reached' : g.arrives == null ? 'Does not arrive with this plan' : `Arrives ${monthName(g.arrives)}`;
  const gap = !g.done && g.last != null && g.arrives != null ? g.arrives - g.last : 0;
  const tag = g.done ? ['good', 'Done'] : g.past ? ['bad', 'Date passed'] : g.late ? ['bad', g.arrives == null ? 'Late' : `${span(gap)} late`] : g.last != null ? ['good', 'On time'] : ['', 'No date'];
  return `<article class="mo-goal">
    <div class="mo-ring">${ring(f.target ? g.saved / f.target : 0, 64, 6)}</div>
    <div class="mo-what"><header><button class="link-title" data-action="editFund" data-id="${f.id}">${esc(f.name)}</button><span class="mo-tag is-${tag[0]}">${tag[1]}</span></header>
      <p class="num">${money0(g.saved)} <small>of ${money0(f.target)}${f.deadline ? `, by ${fmtDate(f.deadline)}` : ''}</small></p>
      <p class="muted">${when}${g.done || !(g.share > 0) ? '' : `. This month: ${money0(g.share)}${g.given > 0 ? `, ${money0(g.given)} is in` : ''}`}</p>
      <div class="row-gap wrap"><button class="btn small" data-action="addContribution" data-id="${f.id}">Add money</button>
        ${(g.late || g.past) && g.arrives != null ? `<button class="btn small ghost" data-action="moveDate" data-id="${f.id}" data-to="${lastDay(g.arrives)}">Move the date to ${monthName(g.arrives)}</button>` : ''}</div></div>
  </article>`;
}

function regularList(rows) {
  const t = today();
  return `<ul class="mo-list">${[...rows].sort((a, b) => perMonth(b) - perMonth(a)).map((r) => {
    const due = nextDue(r, t);
    const how = r.every === 'month' ? '' : `${money0(r.amount)} ${EVERY.find(([k]) => k === r.every)[1].toLowerCase()}`;
    return `<li><button data-action="editRegular" data-id="${r.id}"><span><b>${esc(r.title)}</b><small>${[how, due && `next ${fmtShort(due)}`, r.until && `ends ${fmtDate(r.until)}`].filter(Boolean).join(' · ')}</small></span><span class="num">${money0(perMonth(r))}</span></button></li>`;
  }).join('')}</ul>`;
}

function debtList(p) {
  return `<ul class="mo-list">${p.debts.map((x) => `<li><button data-action="editDebt" data-id="${x.id}"><span><b>${esc(x.title)}</b><small class="${x.end == null ? 'neg' : ''}">${!x.left ? 'Paid off' : x.end == null ? 'The payment is smaller than the interest. This debt never ends.' : `Last payment ${monthName(x.end)}, ${money0(x.payment)} a month`}</small></span><span class="num">${money0(x.left)}</span></button></li>`).join('')}</ul>`;
}

export default {
  render(ctx) {
    const { data, d } = ctx;
    const st = ctx.state;
    const current = moneyMonth(data);
    const entries = data.transactions.length || data.payments.some((x) => x.logged);
    if (st.moneyNow !== current.key) { st.moneyNow = current.key; st.moneyMonth = null; } // a new month has started
    st.moneyMonth ||= `${current.key}-01`;
    const ym = st.moneyMonth.slice(0, 7);
    const { tx, logs, income, spent, out } = monthTotals(ctx, ym);
    const cats = [...data.budget_categories].sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.name.localeCompare(b.name));
    const expenseCats = cats.filter((c) => c.kind === 'expense');
    const budget = expenseCats.reduce((a, c) => a + (c.monthly_limit || 0), 0);
    const spentBy = (id) => tx.filter((t) => t.kind === 'expense' && (t.category_id ?? null) === id).reduce((a, t) => a + t.amount, 0);
    const uncategorised = spentBy(null);

    const info = monthInfo(data);
    const p = info.plan;
    const shown = monthRange(data, ym);
    const list = (id, title, sum, add, body, none) => `<section class="card" id="${id}"><header class="card-head"><div><h2>${title}</h2>${sum ? `<p class="sub">${sum}</p>` : ''}</div><button class="btn small" data-action="${add}">Add</button></header>${body || `<p class="muted">${none}</p>`}</section>`;

    return `<header class="page-head">
      <div>${ONLY.money ? `<p class="eyebrow">Only ${esc(ctx.names[ONLY.money])} sees this page</p>` : ''}<h1>Money</h1></div>
      <div class="page-actions"><button class="btn primary" data-action="logSpend">Log spending</button></div>
    </header>
    ${twice(data)}${p.ready ? '' : setup(p)}${paydayCard(info)}${p.ready ? planCard(p) : ''}
    ${p.ready || p.goals.length ? `<section class="card mo-goals"><header class="card-head"><div><h2>Savings goals</h2><p class="sub">${money0(p.saved)} saved</p></div><button class="btn small" data-action="addFund">Add</button></header>
      ${p.todo.length ? `<div class="mo-aside"><span><b>Put ${money0(p.todoSum)} aside this month</b><small>${p.todo.map((g) => `${esc(g.fund.name)} ${money0(g.todo)}`).join(', ')}</small></span><button class="btn primary" data-action="putAside">I moved it</button></div>` : ''}
      ${p.goals.length ? `<div class="mo-goal-list">${p.goals.map(goalCard).join('')}</div>` : '<p class="muted">Car, trip, emergency fund, a new sofa. Each goal gets an amount and a date.</p>'}</section>` : ''}
    ${p.ready || p.costs.length ? `<div class="grid money-grid mo-lists">
      ${list('mo-costs', 'Fixed costs', p.costs.length ? `${money0(p.fixed)} a month` : '', 'addCosts', p.costs.length ? regularList(p.costs) : '', 'Rent, power, insurance, subscriptions.')}
      <div class="mo-side">${list('mo-debts', 'Debts', p.debts.length ? `${money0(p.debts.reduce((a, x) => a + x.left, 0))} left` : '', 'addDebt', p.debts.length ? debtList(p) : '', 'Loans, credit cards, instalments.')}
      ${list('mo-income', 'Income', p.incomes.length ? `${money0(p.income)} a month` : '', 'addIncome', p.incomes.length ? regularList(p.incomes) : '', 'Salaries and benefits.')}</div>
    </div>` : ''}

    <header class="mo-month"><div><h2>${esc(fmtMonth(st.moneyMonth))}</h2>${paydayOf(data) ? `<p class="sub">${short(shown.start)} to ${short(shown.end)}</p>` : ''}</div>
      <div class="btn-group"><button class="icon-btn round" data-action="prevMonth" aria-label="Previous month">${icon('chevL', 18)}</button>${ym === current.key ? '' : '<button class="btn small ghost" data-action="thisMonth">This month</button>'}<button class="icon-btn round" data-action="nextMonth" aria-label="Next month">${icon('chevR', 18)}</button></div></header>
    <div class="grid money-grid">
      <section class="card">
        <header class="card-head"><div><h2>Budget</h2><p class="sub">${budget ? `${money0(spent)} of ${money0(budget)} spent` : `${money0(spent)} spent`}</p></div><button class="btn small ghost" data-action="addCategory">Category</button></header>
        ${expenseCats.length ? `<ul class="budget">${expenseCats.map((c) => {
          const s = spentBy(c.id);
          const over = c.monthly_limit && s > c.monthly_limit;
          return `<li><button class="budget-row" data-action="editCategory" data-id="${c.id}">
            <span class="row-between"><span>${esc(c.name)}</span><span class="num ${over ? 'neg' : ''}">${money0(s)}${c.monthly_limit ? ` <small>/ ${money0(c.monthly_limit)}</small>` : ''}</span></span>
            ${c.monthly_limit ? bar(s / c.monthly_limit, over ? 'over thin' : 'thin') : ''}</button></li>`;
        }).join('')}${uncategorised ? `<li class="budget-row static"><span class="row-between"><span class="muted">Uncategorised</span><span class="num">${money0(uncategorised)}</span></span></li>` : ''}</ul>`
          : empty('No categories yet', 'Start with a common set and adjust the amounts.', '<button class="btn" data-action="starterCategories">Add common categories</button>')}
      </section>

      ${entries ? `<section class="card">
        <header class="card-head"><div><h2>In and out</h2><p class="sub">The last 6 months of entries</p></div></header>
        ${chart(ctx, st.moneyMonth)}
      </section>` : ''}

      <section class="card ${entries ? 'span-2' : ''}">
        <header class="card-head"><div><h2>Entries</h2>${income ? `<p class="sub">${money0(income)} in, ${money0(out)} out</p>` : ''}</div><button class="btn small" data-action="addTx">Add</button></header>
        ${tx.length + logs.length ? `<ul class="tx-list">${[...tx, ...logs].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || '')).map((t) => {
          const bill = t.logged ? data[t.regular_id ? 'regulars' : 'debts'].find((x) => x.id === (t.regular_id || t.debt_id)) : null;
          const c = bill ? { name: bill.title } : d.category(t.category_id);
          return `<li><button class="tx" data-action="editTx" data-id="${t.id}" ${bill ? 'data-bill' : ''}>
            <span class="tx-date">${fmtDate(t.date).slice(0, 5)}</span>
            <span class="tx-main"><b>${esc(t.note || c?.name || (t.kind === 'income' ? 'Income' : 'Spending'))}</b><small>${esc(c?.name || 'Uncategorised')}${bill ? t.debt_id ? ' · debt' : ' · fixed cost' : ''}</small></span>
            <span class="num ${t.kind === 'income' ? 'pos' : ''}">${t.kind === 'income' ? '+' : '−'}${money(t.amount)}</span>
          </button></li>`;
        }).join('')}</ul>` : `<p class="muted">No entries this month. Tick a bill above when you pay it at once, or log parts of it, such as groceries for Food.</p>`}
      </section>
    </div>`;
  },
  actions: {
    ...commonActions,
    prevMonth(el, ctx) { ctx.state.moneyMonth = addMonths(ctx.state.moneyMonth, -1); ctx.render(); },
    nextMonth(el, ctx) { ctx.state.moneyMonth = addMonths(ctx.state.moneyMonth, 1); ctx.render(); },
    thisMonth(el, ctx) { ctx.state.moneyMonth = null; ctx.render(); },
    addTx(el, ctx) {
      const key = ctx.state.moneyMonth.slice(0, 7);
      if (key === moneyMonth(ctx.data).key) quickSpend(ctx);
      else transactionForm(ctx, null, { date: monthRange(ctx.data, key).start }); // another month needs a date
    },
    logSpend: (el, ctx) => quickSpend(ctx),
    editTx: (el, ctx) => transactionForm(ctx, ctx.data['bill' in el.dataset ? 'payments' : 'transactions'].find((t) => t.id === Number(el.dataset.id))),
    async moveFixed(el, ctx) {
      const list = countedTwice(ctx.data);
      const fresh = list.filter((c) => !c.known);
      const text = [fresh.length && `Add as fixed costs: ${fresh.map((c) => `${c.name} ${money(c.amount)}`).join(', ')}.`, `The monthly budget of ${list.map((c) => c.name).join(', ')} becomes 0. The categories and their entries stay.`].filter(Boolean).join(' ');
      if (!list.length || !(await confirmBox(text, 'Move to fixed costs'))) return;
      if (fresh.length) await api.create('regulars', fresh.map((c) => ({ title: c.name, amount: c.amount, every: 'month', kind: 'cost' })));
      for (const c of list) await api.update('budget_categories', c.id, { monthly_limit: 0 });
      await ctx.refresh();
      toast('Moved to fixed costs', 'good');
    },
    salaryIn: (el, ctx) => salaryForm(ctx, el.dataset.month),
    setBalance: (el, ctx) => salaryForm(ctx, el.dataset.month, { salary: false }),
    changePayday: (el, ctx) => paydayForm(ctx),
    async tickPaid(el, ctx) {
      const i = monthInfo(ctx.data);
      const col = `${el.dataset.kind}_id`;
      const id = Number(el.dataset.id);
      const item = i.items.find((x) => x.kind === el.dataset.kind && x.id === id);
      const was = ctx.data.payments.filter((x) => !x.logged && x.month === i.key && x[col] === id);
      if (!was.length && item.paid) return toast('Your logged payments cover this. Change them under Entries.');
      if (was.length) {
        for (const x of was) await api.remove('payments', x.id);
        // A tick from before the typed balance is already out of that balance. Not paid after all: the money goes back in.
        const back = was.filter(i.inBalance).reduce((a, x) => a + x.amount, 0);
        if (back) await api.update('money_months', i.row.id, { balance: Math.round((i.row.balance + back) * 100) / 100 });
      }
      else await api.create('payments', { month: i.key, [col]: id, amount: item.left, date: today() });
      await ctx.refresh();
      if (!was.length && !monthInfo(ctx.data).toPay) toast('Everything is paid. The rest is yours.', 'good');
    },
    addIncome: (el, ctx) => regularsForm(ctx, 'income'),
    addCosts: (el, ctx) => regularsForm(ctx, 'cost'),
    addDebt: (el, ctx) => debtForm(ctx),
    editEveryday: (el, ctx) => (savingsPlan(ctx.data).everydayFrom === 'categories' ? toast('Your budgets per category add up to this. Change them under Budget.') : everydayForm(ctx)),
    editRegular: (el, ctx) => regularForm(ctx, ctx.data.regulars.find((x) => x.id === Number(el.dataset.id))),
    editDebt: (el, ctx) => debtForm(ctx, ctx.data.debts.find((x) => x.id === Number(el.dataset.id))),
    toCosts: (el, ctx) => (ctx.data.regulars.some((x) => x.kind === 'cost') ? go('mo-costs') : regularsForm(ctx, 'cost')),
    toDebts: () => go('mo-debts'),
    toIncome: () => go('mo-income'),
    // The person moves the money in their bank. This only writes it down.
    async putAside(el, ctx) {
      const { todo, todoSum } = savingsPlan(ctx.data);
      if (!todo.length || !(await confirmBox(`Did you move ${money0(todoSum)} to your savings? The app writes it down for ${todo.map((g) => `${g.fund.name} (${money0(g.todo)})`).join(', ')}.`, 'Yes, write it down'))) return;
      await api.create('fund_contributions', todo.map((g) => ({ fund_id: g.id, amount: g.todo, date: today(), note: 'Savings plan' })));
      await ctx.refresh();
      toast('Written down. This month is done.', 'good');
    },
    async moveDate(el, ctx) {
      const f = ctx.d.fund(Number(el.dataset.id));
      if (!(await confirmBox(`Move the date of ${f.name} from ${fmtDate(f.deadline)} to ${fmtDate(el.dataset.to)}?`, 'Move the date'))) return;
      await api.update('funds', f.id, { deadline: el.dataset.to });
      await ctx.refresh();
      toast('Date moved');
    },
    addFund: (el, ctx) => fundForm(ctx),
    editFund: (el, ctx) => fundForm(ctx, ctx.d.fund(Number(el.dataset.id))),
    addContribution: (el, ctx) => contributionForm(ctx, ctx.d.fund(Number(el.dataset.id))),
    editContribution(el, ctx) {
      const c = ctx.data.fund_contributions.find((x) => x.id === Number(el.dataset.id));
      contributionForm(ctx, ctx.d.fund(c.fund_id), c);
    },
    addCategory: (el, ctx) => categoryForm(ctx),
    editCategory: (el, ctx) => categoryForm(ctx, ctx.d.category(Number(el.dataset.id))),
    async starterCategories(el, ctx) {
      await api.create('budget_categories', STARTER_CATEGORIES.map(([name, kind, monthly_limit], i) => ({ name, kind, monthly_limit, sort: i })));
      await ctx.refresh();
      toast('Categories added. Tap one to set its monthly budget.');
    },
  },
};
