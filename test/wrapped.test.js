import test from 'node:test';
import assert from 'node:assert/strict';
import { derive } from '../public/js/model.js';
import { ds } from '../public/js/lib.js';
import { daysOf, personDay, habitsDay, leftOpen, headline, findDays, partOf } from '../public/js/wrapped.js';
import { TABLES, DEFAULT_SETTINGS } from '../server/db.js';
import { setPeople } from '../public/js/who.js';

setPeople({ me: 'N', p2: 'L' });

const names = { me: 'N', p2: 'L', us: 'Us' };
const iso = (date, h = 10) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).toISOString();
function make(x) {
  const data = { ...Object.fromEntries(Object.keys(TABLES).map((t) => [t, []])), settings: structuredClone(DEFAULT_SETTINGS), ...x };
  return { data, d: derive(data) };
}
const task = (id, x) => ({ id, title: `T${id}`, owner: 'me', recurrence: { freq: 'none' }, created_at: iso('2026-12-01'), state: 'open', ...x });
const NOW = '2026-12-27';

test('a one-off task shows on the day of the tick, a repeating one on its own day', () => {
  const { data, d } = make({ tasks: [task(1, { due_date: '2026-12-10' }), task(2, { due_date: '2026-12-01', recurrence: { freq: 'daily' } })],
    task_completions: [{ task_id: 1, date: '2026-12-10', created_at: iso('2026-12-12') }, { task_id: 2, date: '2026-12-10', created_at: iso('2026-12-11') }] });
  const map = daysOf(data, d, () => true, NOW);
  assert.deepEqual(map.get('2026-12-12').map((x) => x.title), ['T1']);
  assert.equal(map.get('2026-12-12')[0].time, '10:00');
  assert.deepEqual(map.get('2026-12-10').map((x) => [x.title, x.time]), [['T2', '']]);
  assert.deepEqual(leftOpen(data, d, '2026-12-10', 'all'), []);
  assert.deepEqual(leftOpen(data, d, '2026-12-11', 'all').map((t) => t.id), [2]);
});
test('a dropped task that was done stays in the past, and nothing comes from the future', () => {
  const { data, d } = make({ tasks: [task(1, { state: 'dropped' })], task_completions: [{ task_id: 1, date: 'once', created_at: iso('2026-12-12') }], meals: [{ id: 1, date: '2027-01-01', slot: 'dinner', kind: 'out', owner: 'us' }] });
  const map = daysOf(data, d, () => true, NOW);
  assert.deepEqual([...map.keys()], ['2026-12-12']);
});
test('a page that is not allowed gives nothing', () => {
  const x = { transactions: [{ id: 1, date: '2026-12-10', amount: 20, kind: 'expense', owner: 'us', note: 'Shop' }] };
  const a = make(x); const b = make(x);
  assert.equal(daysOf(a.data, a.d, () => true, NOW).get('2026-12-10')[0].out, 20);
  assert.equal(daysOf(b.data, b.d, (p) => p !== 'money', NOW).size, 0);
});
test('trips of many days, repeating events, and the part of the day', () => {
  const { data, d } = make({ trips: [{ id: 1, title: 'Rome', start_date: '2026-12-10', end_date: '2026-12-12', owner: 'us' }], events: [{ id: 1, title: 'Course', date: '2026-12-04', recurrence: 'weekly', owner: 'me', start_time: '18:30', category: 'event' }] });
  const map = daysOf(data, d, () => true, NOW);
  assert.deepEqual([...map.keys()].sort(), ['2026-12-04', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-18', '2026-12-25']);
  assert.equal(map.get('2026-12-11').length, 2);
  assert.equal(partOf(map.get('2026-12-18')[0]), 'evening');
});
test('the headline names people only when it must', () => {
  const p = (mood) => ({ mood });
  assert.equal(headline([], [['me', p(4)]], names), 'A good day.');
  assert.equal(headline([], [['me', p(4)], ['p2', p(4)]], names), 'A good day.');
  assert.equal(headline([], [['me', p(4)], ['p2', p(2)]], names), 'A good day for N, a low day for L.');
  assert.equal(headline([{ kind: 'task' }, { kind: 'task' }], [['me', p(3)], ['p2', null]], names), 'An okay day for N. 2 tasks done.');
  assert.equal(headline([], [['me', null]], names), '');
});
test('search finds journal words, newest first, and respects the person', () => {
  const j = (id, owner, date, note) => ({ id, owner, date, note, good: ['', '', ''], mood: 3 });
  const { data, d } = make({ journal_entries: [j(1, 'me', '2026-12-10', 'Walk at the lake'), j(2, 'me', '2026-12-20', 'The Lake again'), j(3, 'p2', '2026-12-21', 'lake')] });
  const map = daysOf(data, d, () => true, NOW);
  assert.deepEqual(findDays(map, 'lake', 'me').map((x) => x.date), ['2026-12-20', '2026-12-10']);
  assert.deepEqual(findDays(map, 'lake walk', 'all').map((x) => x.date), ['2026-12-10']);
  assert.deepEqual(findDays(map, '  ', 'all'), []);
  assert.equal(personDay(data, d, 'p2', '2026-12-10'), null);
  assert.equal(personDay(data, d, 'p2', '2026-12-21').note, 'lake');
});
test('a habit in the archive still counts on the day it was done', () => {
  const { data, d } = make({ habits: [{ id: 1, title: 'Read', owner: 'me', kind: 'check', archived: true, days: [1, 2, 3, 4, 5, 6, 7], created_at: iso('2026-12-01') }], habit_logs: [{ habit_id: 1, date: '2026-12-10', value: 1 }] });
  assert.equal(habitsDay(data, d, '2026-12-10', 'me').length, 1);
  assert.equal(habitsDay(data, d, '2026-12-11', 'me').length, 0);
});
test('a day in winter keeps its local date', () => { assert.equal(ds(new Date(iso('2026-12-10', 0))), '2026-12-10'); });
