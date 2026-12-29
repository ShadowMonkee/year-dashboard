// Quick entry: type the amount, tap a category, done. It has its own number pad, so no keyboard opens.
import { esc, api, today, addDays, money, money0, toast } from './lib.js';
import { icon } from './icons.js';
import { isFixedCost, moneyMonth, inRange, monthInfo, spendCosts, costLeft, paymentRow } from './budget.js';
import { transactionForm } from './forms.js';

const FIRST = 8;

// The categories used most in the last 90 days come first. Fixed costs such as rent come last, because they need no entry.
export function spendCategories(data, t = today()) {
  const from = addDays(t, -90);
  const used = new Map();
  for (const x of data.transactions) if (x.kind === 'expense' && x.date >= from) used.set(x.category_id, (used.get(x.category_id) || 0) + 1);
  const fixed = (c) => isFixedCost(c, data) && !used.has(c.id);
  return data.budget_categories.filter((c) => c.kind === 'expense')
    .map((c) => ({ ...c, uses: used.get(c.id) || 0, fixed: fixed(c) }))
    .sort((a, b) => a.fixed - b.fixed || b.uses - a.uses || (a.sort || 0) - (b.sort || 0) || a.id - b.id);
}

// The typed text after one more key. At most 6 digits and 2 decimals.
export function typeKey(text, key) {
  if (key === 'back') return text.slice(0, -1);
  if (key === ',') return text.includes(',') ? text : `${text || '0'},`;
  const [whole, dec] = text.split(',');
  if (dec != null) return dec.length < 2 ? text + key : text;
  if (whole === '0') return key;
  return whole.length < 6 ? text + key : text;
}
export const amountOf = (text) => Number((text || '0').replace(',', '.')) || 0;

// What is left of the budget, for the message after an entry.
export function budgetLeft(data, cat, date, t = today()) {
  const now = inRange(moneyMonth(data, t));
  if (!cat?.monthly_limit || !now({ date })) return '';
  const spent = data.transactions.filter((x) => x.kind === 'expense' && x.category_id === cat.id && now(x)).reduce((a, x) => a + x.amount, 0);
  const left = Math.round((cat.monthly_limit - spent) * 100) / 100;
  return left >= 0 ? `${money0(left)} left this month.` : `${money0(-left)} over the budget.`;
}

const word = (s) => (String(s).toLowerCase().match(/[\p{L}\d]+/u) || [''])[0];

export function quickSpend(ctx, { trip = null } = {}) {
  document.querySelector('dialog.sp')?.remove();
  const costs = trip ? [] : spendCosts(ctx.data); // spending on a trip has a category
  // A category with the name of a bill would be the same button twice.
  const cats = spendCategories(ctx.data).filter((c) => !costs.some((x) => x.title.toLowerCase() === c.name.toLowerCase() || (c.fixed && word(x.title) === word(c.name))));
  const openCosts = costs.filter((x) => !x.paid).slice(0, 4);
  const comma = money(1.5).includes(',') ? ',' : '.';
  let text = '';
  let date = today();
  const daily = cats.filter((c) => !c.fixed);
  const short = (daily.length ? daily : cats).slice(0, openCosts.length ? 5 : FIRST - 1);
  let all = short.length === cats.length && openCosts.length === costs.length;
  let busy = false;
  const dlg = document.createElement('dialog');
  dlg.className = 'modal modal-sm sp';
  dlg.innerHTML = `<div class="sp-box">
    <header class="modal-head"><h2>${trip ? `Spending: ${esc(trip.title)}` : 'Spending'}</h2><button type="button" class="icon-btn" data-x aria-label="Close">${icon('close', 18)}</button></header>
    <p class="sp-amount num" aria-live="polite"></p>
    <div class="sp-days" role="group" aria-label="Day"><button data-day="0">Today</button><button data-day="-1">Yesterday</button></div>
    <div class="sp-pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'].map((k) => `<button data-key="${k}" ${k === 'back' ? 'aria-label="Delete the last digit"' : ''}>${k === 'back' ? icon('chevL', 20) : k === ',' ? comma : k}</button>`).join('')}</div>
    <p class="sp-ask" role="status"></p>
    <div class="sp-cats"></div>
    <button class="link sp-more" data-more>Add a note, another day or income</button>
  </div>`;
  document.body.append(dlg);
  const $ = (q) => dlg.querySelector(q);
  const draw = () => {
    const [whole, dec] = text.split(',');
    const shown = money0(Number(whole || 0));
    $('.sp-amount').textContent = dec == null ? shown : shown.replace(/(\d)(?=\D*$)/, `$1${comma}${dec}`);
    dlg.classList.toggle('is-empty', !amountOf(text));
    $('.sp-ask').textContent = 'Tap what it was for to save';
    $('.sp-ask').classList.remove('bad');
    dlg.querySelectorAll('[data-day]').forEach((b) => b.setAttribute('aria-pressed', String(addDays(today(), Number(b.dataset.day)) === date)));
    const list = all ? cats : short;
    const bills = all ? costs : openCosts;
    $('.sp-cats').innerHTML = `${bills.length ? `<h3>Fixed costs</h3>${bills.map((x) => `<button data-cost="${x.kind}" data-id="${x.id}" class="${x.paid ? 'is-paid' : ''}">${esc(x.title)}<small>${x.paid ? 'paid' : `${money0(x.left)} left`}</small></button>`).join('')}<h3>Everyday</h3>` : ''}${list.map((c) => `<button data-cat="${c.id}">${esc(c.name)}</button>`).join('')}${all ? (cats.some((c) => /^other$/i.test(c.name)) ? '' : `<button data-cat="">${cats.length ? 'Other' : 'Save'}</button>`) : `<button class="quiet" data-all>${costs.length ? 'Show all' : 'All categories'}</button>`}`;
  };
  const close = () => { dlg.close(); dlg.remove(); };
  const key = (k) => { text = typeKey(text, k); draw(); };

  async function store(id, cost = null) {
    const amount = amountOf(text);
    if (!amount) {
      $('.sp-ask').textContent = 'Type the amount first';
      $('.sp-ask').classList.add('bad');
      return;
    }
    if (busy) return;
    busy = true;
    const cat = cats.find((c) => c.id === id);
    let row;
    try {
      row = cost ? await api.create('payments', paymentRow(ctx.data, cost, { amount, date })) : await api.create('transactions', { amount, date, kind: 'expense', category_id: id, ...(trip ? { trip_id: trip.id } : {}) });
    } catch (e) {
      busy = false; // the sheet stays open, so the amount is not lost
      $('.sp-ask').textContent = e.message || 'Not saved. Try again.';
      $('.sp-ask').classList.add('bad');
      return;
    }
    close();
    await ctx.refresh();
    const now = cost && inRange(moneyMonth(ctx.data))({ date }) ? monthInfo(ctx.data).items.find((x) => x.kind === cost.kind && x.id === cost.id) : null;
    const rest = cost ? (cost.ticked ? 'It was already ticked as paid, so this counts on top.' : now ? costLeft(now) : '') : budgetLeft(ctx.data, cat, date);
    toast([`${money(amount)}${cost ? ` for ${cost.title}` : cat ? ` for ${cat.name}` : ' saved'}.`, rest].filter(Boolean).join(' '), 'good', {
      label: 'Undo',
      run: async () => { await api.remove(cost ? 'payments' : 'transactions', row.id); await ctx.refresh(); toast('Entry removed'); },
    });
  }

  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-x]')) return close();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.key) key(b.dataset.key);
    else if (b.dataset.day) { date = addDays(today(), Number(b.dataset.day)); draw(); }
    else if ('all' in b.dataset) { all = true; draw(); }
    else if (b.dataset.cost) store(null, costs.find((x) => x.kind === b.dataset.cost && x.id === Number(b.dataset.id)));
    else if ('cat' in b.dataset) store(b.dataset.cat ? Number(b.dataset.cat) : null);
    else if ('more' in b.dataset) { close(); transactionForm(ctx, null, { date, ...(amountOf(text) ? { amount: amountOf(text) } : {}), ...(trip ? { trip_id: trip.id } : {}) }); }
  });
  // On a computer: type the amount on the keyboard.
  dlg.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^\d$/.test(e.key)) key(e.key);
    else if (e.key === ',' || e.key === '.') key(',');
    else if (e.key === 'Backspace') key('back');
    else return;
    e.preventDefault();
  });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  draw();
  dlg.tabIndex = -1;
  dlg.autofocus = true;
  dlg.showModal();
  dlg.focus();
}
