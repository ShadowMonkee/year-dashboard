// Rules for household chores: whose turn it is and when a chore is due next.
// Shared by the browser and the server, like grocery.js.
import { addDays, parse, ds } from './lib.js';
import { isPerson } from './who.js';

export const UNITS = [['day', 'days'], ['week', 'weeks'], ['month', 'months'], ['year', 'years']];

const clampEvery = (n) => Math.max(1, Math.trunc(Number(n) || 1));

function plus(date, n, unit) {
  if (unit === 'day') return addDays(date, n);
  if (unit === 'week') return addDays(date, n * 7);
  const from = parse(date);
  const months = from.getMonth() + n * (unit === 'year' ? 12 : 1);
  const lastDay = new Date(from.getFullYear(), months + 1, 0).getDate(); // 31 January + 1 month = 28 February
  return ds(new Date(from.getFullYear(), months, Math.min(from.getDate(), lastDay)));
}

// The due date after the chore is done on `doneOn`.
// repeat=done counts from the day it was done. repeat=fixed keeps to the schedule from start_date.
export function nextDue(chore, doneOn) {
  const every = clampEvery(chore.every);
  if (chore.repeat !== 'fixed') return plus(doneOn, every, chore.unit);
  const start = chore.start_date || chore.next_due;
  const after = doneOn > chore.next_due ? doneOn : chore.next_due;
  let n = 1;
  let date = plus(start, every, chore.unit);
  while (date <= after && n < 20000) { n++; date = plus(start, every * n, chore.unit); }
  return date;
}

// share=alternate takes turns. The other values always mean the same person.
export const whoseTurn = (chore) => (chore.share === 'alternate' ? (isPerson(chore.turn) ? chore.turn : 'me') : chore.share || 'us');

export function describeEvery(chore) {
  const n = clampEvery(chore.every);
  const [one, many] = UNITS.find(([k]) => k === chore.unit) || UNITS[1];
  return n === 1 ? `Every ${one}` : `Every ${n} ${many}`;
}
