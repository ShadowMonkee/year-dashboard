// The rules of the daily check: hours slept, mood, energy, medicine. No drawing here.
import { isoDow } from './lib.js';

export const ENERGY = [[10, 'Empty'], [30, 'Low'], [50, 'Okay'], [70, 'Good'], [90, 'Full']];
// The journal has a slider from 0 to 100. The check shows the nearest of five steps.
export const energyStep = (v) => (v == null ? null : ENERGY.reduce((a, x) => (Math.abs(x[0] - v) < Math.abs(a[0] - v) ? x : a)));

export const medsOn = (data, owner, date) => (data.medicines || [])
  .filter((m) => m.owner === owner && !m.stopped && (!m.days?.length || m.days.includes(isoDow(date))))
  .sort((a, b) => (a.time || '').localeCompare(b.time || '') || a.id - b.id);
export const isTaken = (data, id, date) => (data.medicine_logs || []).some((l) => l.medicine_id === id && l.date === date && l.taken);

// What one person has answered today. A medicine with a later time does not hold the check open.
export function checkOf(data, owner, date, clock) {
  const sleep = data.sleep_logs.find((x) => x.owner === owner && x.date === date)?.hours ?? null;
  const j = data.journal_entries.find((x) => x.owner === owner && x.date === date);
  const meds = medsOn(data, owner, date).map((m) => ({ ...m, taken: isTaken(data, m.id, date), later: !!m.time && m.time > clock }));
  const due = meds.filter((m) => !m.later || m.taken);
  const steps = [sleep != null, !!j?.mood, j?.energy != null, ...(meds.length ? [due.every((m) => m.taken)] : [])];
  return { sleep, mood: j?.mood || null, energy: j?.energy ?? null, meds, waiting: meds.filter((m) => m.later && !m.taken), steps, done: steps.every(Boolean) };
}
