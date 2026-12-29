import test from 'node:test';
import assert from 'node:assert/strict';
import { checkOf, medsOn, energyStep } from '../public/js/daily.js';
import { reminders, dueNow } from '../server/reminders.js';
import { TABLES, DEFAULT_SETTINGS } from '../server/db.js';
import { setPeople } from '../public/js/who.js';

setPeople({ me: 'N', p2: 'L' });

const day = '2027-01-04'; // a Monday
const old = '2026-12-01T08:00:00Z';
const data = (x = {}) => ({ ...Object.fromEntries(Object.keys(TABLES).map((t) => [t, []])), settings: structuredClone(DEFAULT_SETTINGS), ...x });
const med = (id, x = {}) => ({ id, owner: 'me', title: `M${id}`, dose: '', time: null, days: [], stopped: false, updated_at: old, ...x });
const full = { sleep_logs: [{ owner: 'me', date: day, hours: 7.5 }], journal_entries: [{ owner: 'me', date: day, mood: 4, energy: 0 }] };

test('without medicine the check has three steps, and energy 0 counts', () => {
  assert.deepEqual(checkOf(data(), 'me', day, '09:00').steps, [false, false, false]);
  assert.equal(checkOf(data(full), 'me', day, '09:00').done, true);
  assert.equal(checkOf(data(full), 'p2', day, '09:00').done, false);
});
test('an open medicine keeps the check open, a later one does not', () => {
  const medicines = [med(1), med(2, { time: '22:00' })];
  assert.equal(checkOf(data({ ...full, medicines }), 'me', day, '09:00').done, false);
  const medicine_logs = [{ medicine_id: 1, date: day, taken: true }];
  const c = checkOf(data({ ...full, medicines, medicine_logs }), 'me', day, '09:00');
  assert.equal(c.done, true);
  assert.deepEqual(c.waiting.map((m) => m.id), [2]);
  assert.equal(checkOf(data({ ...full, medicines, medicine_logs }), 'me', day, '22:30').done, false);
});
test('only own medicine, on its days, and not when stopped', () => {
  const medicines = [med(1, { days: [2] }), med(2, { days: [1] }), med(3, { stopped: true }), med(4, { owner: 'p2' })];
  assert.deepEqual(medsOn(data({ medicines }), 'me', day).map((m) => m.id), [2]);
});
test('energy shows the nearest step', () => {
  assert.equal(energyStep(null), null);
  assert.equal(energyStep(0)[1], 'Empty');
  assert.equal(energyStep(65)[1], 'Good');
});
test('one reminder per time, to its owner, and not after the tick', () => {
  const now = new Date(2027, 0, 4, 8, 5).getTime();
  const get = (x, who = 'me', prefs = {}) => dueNow(reminders(data({ medicines: [med(1, { time: '08:00', dose: '1 tablet' }), med(2, { time: '08:00' }), med(3, { time: '21:00' }), med(4)], ...x }), who, prefs, now), { now }).filter((r) => r.keys[0].startsWith('meds'));
  assert.equal(get({}).length, 1);
  assert.match(get({})[0].body, /M1, 1 tablet\nM2/);
  assert.equal(get({ medicine_logs: [{ medicine_id: 1, date: day, taken: true }] })[0].title, 'Time to take M2');
  assert.equal(get({ medicine_logs: [1, 2].map((id) => ({ medicine_id: id, date: day, taken: true })) }).length, 0);
  assert.equal(get({}, 'p2').length, 0);
  assert.equal(get({}, 'me', { meds: false }).length, 0);
});
