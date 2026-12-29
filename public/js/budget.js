// The savings plan: what is left each month, how it is split over the savings goals, and when each goal arrives.
// Only sums, no screens. Works in the browser and on the server.
import { today, parse, ds, monthStart, addMonths, daysInMonth, addDays, daysBetween, money0, MONTHS } from './lib.js';

export const EVERY = [['month', 'Every month'], ['week', 'Every week'], ['quarter', 'Every 3 months'], ['half', 'Every 6 months'], ['year', 'Every year']];
const PER_MONTH = { week: 52 / 12, month: 1, quarter: 1 / 3, half: 1 / 6, year: 1 / 12 };
const MONTHS_OF = { month: 1, quarter: 3, half: 6, year: 12 };
export const perMonth = (r) => (r.amount || 0) * (PER_MONTH[r.every] ?? 1);
const LAST = 600; // 50 years: longer than this counts as never

const idx = (s) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1;
export const monthName = (i) => `${MONTHS[i % 12]} ${Math.floor(i / 12)}`;
export const lastDay = (i) => { const s = `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`; return `${s.slice(0, 8)}${daysInMonth(s)}`; };
const cents = (v) => Math.round(v * 100) / 100;

// The next day a fixed cost is due, from any one day it was due. Empty when no day is known, or when it has ended.
export function nextDue(r, t = today()) {
  if (!r.date) return '';
  let day = r.date;
  if (r.every === 'week') { const d = parse(day); while (ds(d) < t) d.setDate(d.getDate() + 7); day = ds(d); } else {
    const want = Number(r.date.slice(8, 10));
    const step = MONTHS_OF[r.every] || 1;
    for (let i = 0; day < t && i < 2000; i += step) { const m = addMonths(monthStart(r.date), i + step); day = `${m.slice(0, 8)}${String(Math.min(want, daysInMonth(m))).padStart(2, '0')}`; }
  }
  return r.until && day > r.until ? '' : day;
}

// A debt today: the amount of the day the person wrote it down, minus the payments since then, plus interest.
// end = the month of the last payment, or null when the payment is too small to ever finish.
export function debtNow(debt, t = today()) {
  let left = debt.balance || 0;
  const pay = debt.payment || 0;
  const rate = (debt.rate || 0) / 1200;
  const from = debt.balance_date || t;
  const day = debt.day || Number(from.slice(8, 10));
  const due = (i) => { const last = lastDay(i); return `${last.slice(0, 8)}${String(Math.min(day, Number(last.slice(8, 10)))).padStart(2, '0')}`; };
  let i = idx(from);
  if (due(i) <= from) i++;
  const step = () => { left = Math.max(0, cents(left + left * rate - pay)); };
  let end = left ? null : idx(t);
  for (; due(i) <= t && left > 0; i++) { step(); if (!left) end = i; }
  const now = left;
  for (let n = 0; left > 0 && n < LAST; n++, i++) { step(); if (!left) end = i; }
  return { left: now, end, endDate: end == null ? '' : due(end), months: end == null ? null : Math.max(0, end - idx(t)) };
}

// ---------- The money month ----------
// It starts when the salary comes, and has the name of the month it pays for: 26 December to 25 January is "January".
// payday 0 or 1 = normal calendar months. A row in money_months moves the start of one month to the real day.
const keyOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
export const paydayOf = (data) => { const p = Math.round(Number(data.settings?.payday) || 0); return p > 1 && p <= 31 ? p : 0; };
const rowOf = (data, key) => (data.money_months || []).find((m) => m.month === key) || null;
export function usualStart(data, key) {
  const p = paydayOf(data);
  if (!p) return `${key}-01`;
  const first = p >= 15 ? addMonths(`${key}-01`, -1) : `${key}-01`;
  return `${first.slice(0, 8)}${String(Math.min(p, daysInMonth(first))).padStart(2, '0')}`;
}
const startOf = (data, i) => (paydayOf(data) && rowOf(data, keyOf(i))?.start) || usualStart(data, keyOf(i));
export function monthRange(data, key) {
  const i = idx(`${key}-01`);
  return { i, key, start: startOf(data, i), end: addDays(startOf(data, i + 1), -1), name: monthName(i) };
}
export function moneyMonth(data, t = today()) {
  if (!paydayOf(data)) return monthRange(data, t.slice(0, 7));
  for (let i = idx(t) + 2; ; i--) if (startOf(data, i) <= t || i < idx(t) - 3) return monthRange(data, keyOf(i));
}
export const inRange = (m) => (x) => x.date >= m.start && x.date <= m.end;

// What is left to pay in this money month, and what is free to spend until the next salary.
export function monthInfo(data, t = today()) {
  const m = moneyMonth(data, t);
  const row = rowOf(data, m.key);
  const p = savingsPlan(data, t);
  const sum = (list, f) => cents(list.reduce((a, x) => a + f(x), 0));
  // A tick belongs to its month. A logged payment belongs to its day, also when the salary comes early or late.
  const paid = (data.payments || []).filter((x) => (x.logged ? inRange(m)(x) && x.date <= t : x.month === m.key));
  const items = [];
  let keep = 0; // the part of yearly costs that has to wait in the bank
  for (const r of p.costs) {
    const item = { kind: 'regular', id: r.id, title: r.title, amount: r.amount, due: '' };
    const months = MONTHS_OF[r.every];
    const due = nextDue(r, m.start);
    if (r.every === 'week') {
      let n = 0;
      for (let day = due; day && day <= m.end && (!r.until || day <= r.until); day = addDays(day, 7)) n++;
      item.amount = cents(r.date ? n * r.amount : perMonth(r));
      if (n) item.title = `${r.title} (${n} ×)`;
      if (!item.amount) continue;
    } else if (months > 1) {
      const pays = paid.some((x) => x.regular_id === r.id);
      if (!pays && (!due || due > m.end)) {
        if (due) {
          const to = moneyMonth(data, due).i;
          const made = moneyMonth(data, (r.created_at || t).slice(0, 10)).i;
          const from = Math.min(m.i, Math.max(made, to - months + 1));
          keep += r.amount * (m.i - from + 1) / (to - from + 1);
        } else if (!r.date) keep += perMonth(r);
        continue;
      }
      item.due = due <= m.end ? due : '';
    } else item.due = due && due <= m.end ? due : '';
    items.push(item);
  }
  for (const x of p.debts) {
    const { left } = debtNow(x, addDays(m.start, -1)); // the last payment can fall into this month
    if (left > 0) items.push({ kind: 'debt', id: x.id, title: x.title, amount: Math.min(x.payment || 0, left), due: '' });
  }
  for (const it of items) {
    const own = paid.filter((x) => x[`${it.kind}_id`] === it.id);
    it.given = sum(own, (x) => x.amount);
    it.logs = own.filter((x) => x.logged).length;
    it.ticked = own.some((x) => !x.logged);
    it.left = it.ticked ? 0 : Math.max(0, cents(it.amount - it.given));
    it.paid = !it.left;
    it.over = Math.max(0, cents(it.given - it.amount));
  }
  items.sort((a, b) => a.paid - b.paid || (a.due || '9').localeCompare(b.due || '9') || b.amount - a.amount);
  keep = cents(keep);
  const toPay = sum(items, (x) => x.left);
  const tx = (data.transactions || []).filter(inRange(m));
  const spent = sum(tx.filter((x) => x.kind === 'expense'), (x) => x.amount);
  const savings = p.ready ? p.todoSum : 0;

  let balance = null;
  let inBalance = () => false; // is this payment already out of the typed balance?
  if (row?.balance != null) {
    // The typed balance holds everything up to that moment. Only what came later changes it.
    const at = row.balance_at || `${row.start}T00:00`;
    const day = at.length > 16 ? ds(new Date(at)) : at.slice(0, 10);
    const later = (x) => x.date > day || (x.date === day && (x.created_at || '') > at);
    inBalance = (x) => !later(x);
    balance = cents(row.balance - sum(paid.filter(later), (x) => x.amount)
      + sum((data.transactions || []).filter((x) => later(x) && x.date <= t), (x) => (x.kind === 'income' ? x.amount : -x.amount))
      - sum((data.fund_contributions || []).filter(later), (x) => x.amount));
  }
  const free = balance != null ? cents(balance - toPay - savings - keep) : p.everyday > 0 ? cents(p.everyday - spent - sum(items, (x) => (x.logs ? x.over : 0))) : null;
  // Which month can the tap on "Salary is in" start? This one in its first days, or the next one when the salary is early.
  let ask = null;
  if (paydayOf(data)) {
    const next = monthRange(data, keyOf(m.i + 1));
    if (!row && daysBetween(m.start, t) <= 12) ask = m.key;
    else if (daysBetween(t, next.start) <= 7) ask = next.key;
  }
  return { ...m, row, plan: p, items, toPay, savings, keep, spent, balance, inBalance, free, ask, early: !!ask && ask !== m.key };
}

// The bills of this money month. Money logged on one of them comes off what is still to pay. The open ones come first.
export function spendCosts(data, t = today()) {
  const from = addDays(t, -90);
  const uses = (x) => data.payments.filter((p) => p.logged && p[`${x.kind}_id`] === x.id && p.date >= from).length;
  return monthInfo(data, t).items.map((x) => ({ ...x, uses: uses(x) })).sort((a, b) => a.paid - b.paid || b.uses - a.uses || b.left - a.left);
}
export const costLeft = (x) => (x.over ? `${money0(x.over)} more than planned.` : x.left ? `${money0(x.left)} left this month.` : 'All paid for this month.');
export const paymentRow = (data, cost, { amount, date, note = '' }) => ({ month: moneyMonth(data, date).key, regular_id: cost.kind === 'regular' ? cost.id : null, debt_id: cost.kind === 'debt' ? cost.id : null, amount, date, note, logged: 1 });

export function savingsPlan(data, t = today()) {
  const mm = moneyMonth(data, t);
  const month = mm.i;
  const from = mm.start;
  const by = (day) => moneyMonth(data, day).i;
  const live = (data.regulars || []).filter((r) => !r.archived && (!r.until || idx(r.until) >= month));
  const incomes = live.filter((r) => r.kind === 'income');
  const costs = live.filter((r) => r.kind !== 'income');
  const debts = (data.debts || []).filter((x) => !x.archived).map((x) => { const n = debtNow(x, t); return { ...x, ...n, endsIn: n.endDate ? by(n.endDate) : null }; });
  const sum = (list, f) => cents(list.reduce((a, x) => a + f(x), 0));
  const limits = sum((data.budget_categories || []).filter((c) => c.kind === 'expense'), (c) => c.monthly_limit || 0);
  const one = Number(data.settings.everyday) || 0;
  const everyday = Math.max(limits, one); // the higher one: a half-filled budget must not make the savings look bigger
  const lasts = (r, i) => !r.until || idx(r.until) >= i;
  // What is left in a month that comes later: an ended cost or a paid debt gives its money back.
  const freeIn = (i) => sum(incomes.filter((r) => lasts(r, i)), perMonth) - sum(costs.filter((r) => lasts(r, i)), perMonth)
    - sum(debts.filter((x) => x.left > 0 && (x.endsIn == null || x.endsIn >= i)), (x) => x.payment || 0) - everyday;
  const income = sum(incomes, perMonth);
  const fixed = sum(costs, perMonth);
  const debt = sum(debts.filter((x) => x.left > 0), (x) => x.payment || 0);
  const free = cents(income - fixed - debt - everyday);

  const start = (data.funds || []).filter((f) => !f.archived).map((f) => {
    const all = (data.fund_contributions || []).filter((c) => c.fund_id === f.id);
    const saved = sum(all, (c) => c.amount);
    const given = sum(all.filter((c) => c.date >= from), (c) => c.amount);
    const late = !!f.deadline && f.deadline < t;
    // With a payday, the money of a month is there from its first day. In a calendar month it only counts when the date is near the end.
    const last = f.deadline ? Math.max(month, paydayOf(data) ? by(f.deadline) : idx(f.deadline) - (Number(f.deadline.slice(8, 10)) >= 25 ? 0 : 1)) : null;
    return { fund: f, id: f.id, saved, given, left: Math.max(0, cents(f.target - saved)), before: Math.max(0, cents(f.target - saved + given)), last, past: late };
  });
  const order = [...start].sort((a, b) => (a.last ?? 1e9) - (b.last ?? 1e9) || a.id - b.id);

  // Month by month: goals with a date get what they need, the earliest date first. The rest goes to goals without a date.
  function run(extra = 0) {
    const left = new Map(order.map((g) => [g.id, g.before]));
    const arrive = new Map();
    const share = new Map();
    let spare = 0;
    for (let k = 0; k < LAST && [...left.values()].some((v) => v > 0); k++) {
      let money = Math.max(0, cents(freeIn(month + k) + extra));
      for (const g of order) {
        const open = left.get(g.id);
        if (!open) continue;
        const need = g.last == null ? open : cents(open / Math.max(1, g.last - (month + k) + 1));
        let give = Math.min(open, money, need);
        if (k === 0) { share.set(g.id, cents(give)); give = Math.min(open, Math.max(give, g.given)); } // more than planned counts too
        money = Math.max(0, cents(money - give));
        const rest = cents(open - give);
        left.set(g.id, rest < 0.02 ? 0 : rest);
        if (!left.get(g.id)) arrive.set(g.id, month + k);
      }
      if (k === 0) spare = money;
    }
    return { arrive, share, spare };
  }
  const now = run();
  const goals = order.map((g) => {
    const arrives = g.left ? now.arrive.get(g.id) ?? null : null;
    const share = g.left || g.given > 0 ? now.share.get(g.id) || 0 : 0;
    return { ...g, share, todo: Math.min(g.left, Math.max(0, cents(share - g.given))), arrives, done: !g.left, late: !!g.left && g.last != null && (g.past || arrives == null || arrives > g.last) };
  });
  // The smallest extra amount per month that puts every goal with a coming date on time.
  let extra = 0;
  const behind = goals.filter((g) => g.late && !g.past);
  if (behind.length) {
    const ok = (e) => { const r = run(e); return behind.every((g) => (r.arrive.get(g.id) ?? 1e9) <= g.last); };
    let lo = 0;
    let hi = goals.reduce((a, g) => a + g.before, 0) + Math.max(0, -free) + 10;
    if (ok(hi)) { for (let i = 0; i < 40 && hi - lo > 0.5; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; } extra = Math.round(hi / 5) * 5; if (!extra || !ok(extra)) extra += 5; }
  }
  const todo = goals.filter((g) => g.todo >= 0.01);
  return { month, end: mm.end, incomes, costs, debts, income, fixed, debt, everyday, everydayFrom: limits > one ? 'categories' : 'one', free, goals, behind, extra, spare: goals.some((g) => !g.done) ? now.spare : Math.max(0, free), todo, todoSum: sum(todo, (g) => g.todo), saved: sum(goals, (g) => g.saved), given: sum(goals, (g) => g.given), ready: incomes.length > 0 && costs.length > 0 && everyday > 0 }; // without all three the amount is far too high
}

// Budget categories that are really fixed costs, such as rent. They would count twice: as a budget and as a fixed cost.
// known = a fixed cost with the same first word is already there, so only the budget has to go.
const FIXED_NAME = /\b(rent|mortgage|utilit|phone|internet|subscription|insurance|electric|power|water|heating|streaming|gym)/i;
const firstWord = (s) => (String(s).toLowerCase().match(/[\p{L}\d]+/u) || [''])[0];
const costWords = (data) => new Set((data.regulars || []).filter((r) => r.kind !== 'income' && !r.archived).map((r) => firstWord(r.title)));
export const isFixedCost = (cat, data) => FIXED_NAME.test(cat.name) || costWords(data).has(firstWord(cat.name));
export function countedTwice(data) {
  const costs = costWords(data);
  return (data.budget_categories || []).filter((c) => c.kind === 'expense' && c.monthly_limit > 0 && (FIXED_NAME.test(c.name) || costs.has(firstWord(c.name))))
    .map((c) => ({ id: c.id, name: c.name, amount: c.monthly_limit, known: costs.has(firstWord(c.name)) }));
}

// "Rent 900", "Car insurance 480 a year", "Internet 39,90". One per line. Returns { rows, bad }.
export function parseRegulars(text, kind) {
  const rows = [];
  const bad = [];
  for (const line of String(text || '').split('\n').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(.*\S)[\s:=-]+(\d[\d.,]*)\s*(?:€|euros?|eur)?\s*(\D*)$/i.exec(line) || /^(.+?)[\s:=-]+(\d[\d.,]*)\s*(?:€|euros?|eur)?\s*(.*)$/i.exec(line);
    const amount = m ? toAmount(m[2]) : NaN;
    if (!m || !(amount > 0)) { bad.push(line); continue; }
    const tail = m[3].toLowerCase();
    const every = /year|annual|yr|jahr|\ban\b/.test(tail) ? 'year' : /half|6 month/.test(tail) ? 'half' : /quarter|3 month/.test(tail) ? 'quarter' : /week/.test(tail) ? 'week' : 'month';
    if (tail && every === 'month' && !/month|monat|lun/.test(tail)) { bad.push(line); continue; }
    rows.push({ title: m[1].replace(/[\s:=-]+$/, ''), amount, every, kind });
  }
  return { rows, bad };
}
// 1.234,56 and 1,234.56 and 39,90 and 1.200
export function toAmount(s) {
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (last < 0) return Number(s);
  const end = s.slice(last + 1);
  const whole = s.slice(0, last).replace(/[.,]/g, '');
  return end.length === 3 && whole ? Number(whole + end) : Number(`${whole || 0}.${end || 0}`);
}
