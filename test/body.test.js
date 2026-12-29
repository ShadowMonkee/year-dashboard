import test from 'node:test';
import assert from 'node:assert/strict';
import { METRICS, EXAMPLE, AI_TEXT, parseBody, lastTwo } from '../public/js/body.js';
import { TABLES, openDb, makeRepo } from '../server/db.js';
import { setPeople } from '../public/js/who.js';

setPeople({ me: 'N', p2: 'L' });

const T = '2026-12-26';
const one = (x, known) => parseBody(typeof x === 'string' ? x : JSON.stringify(x), known, T);
const day = { date: '2026-12-18', time: '12:09', weight_kg: 105.7, bmi: 30.2, body_fat_pct: 22.3, muscle_kg: 44.6, body_fat_kg: 23.57, body_fat_index: 4, obesity_level: 4, ideal_weight_kg: 74.9, visceral_fat: 8, lean_kg: 82.1, water_pct: 56.4, bone_kg: 4, protein_pct: 17.7, bmr_kcal: 2144, metabolic_age: 33, body_type: 'Obese Type' };

test('the example for the AI can be imported without a warning', () => {
  const r = one(EXAMPLE);
  assert.equal(r.days.length, 2);
  assert.deepEqual([r.errors, r.days.flatMap((d) => d.warnings)], [[], []]);
  assert.ok(METRICS.every((m) => AI_TEXT.includes(`"${m.key}"`) && r.days[0].row[m.key] != null && TABLES.body_logs.columns[m.key]));
});
test('a real weighing keeps every value', () => assert.deepEqual(one(day), { days: [{ row: day, warnings: [], twice: false }], errors: [] }));
test('answers of an AI in other shapes', () => {
  const j = JSON.stringify(day);
  for (const x of [`Here you go:\n\`\`\`json\n[${j}]\n\`\`\`\nDone [1].`.replace(' [1]', ''), `\`\`\`json\n${j}\n\`\`\``, JSON.stringify({ weighings: [day] }), j.replaceAll('"', '“')]) assert.equal(one(x).days[0]?.row.weight_kg, 105.7, x);
  assert.equal(one(`${j}\n${JSON.stringify({ ...day, date: '2026-12-11' })}`).days.length, 2);
});
test('units, commas and dates of the scale', () => {
  const { row } = one({ date: '2026/12/18 12:09:40', weight_kg: '105,70kg', bmr_kcal: '2.144 kcal', metabolic_age: '33years old', water_pct: '56.4%' }).days[0];
  assert.deepEqual(row, { date: '2026-12-18', time: '12:09', weight_kg: 105.7, bmr_kcal: 2144, metabolic_age: 33, water_pct: 56.4 });
  assert.equal(one({ date: '18.12.2026', weight_kg: 90 }).days[0].row.date, '2026-12-18');
});
test('wrong input is named and not imported', () => {
  for (const x of ['hello', '[{"date":"2026-12-18"', { weight_kg: 90 }, { date: '2026-02-30', weight_kg: 90 }, { date: '2027-01-01', weight_kg: 90 }, { date: '2026-12-18' }, '[1,null]', '[[]]']) { const r = one(x); assert.ok(!r.days.length && r.errors.length, JSON.stringify(x)); }
  assert.deepEqual(one('  '), { days: [], errors: [] });
  const r = one([{ ...day, weight_kg: 1057, sugar: 3 }, { date: 'x' }]);
  assert.ok(r.days[0].row.weight_kg === undefined && r.days[0].warnings.length === 2 && r.errors.length === 1);
});
test('values that do not fit together give a warning', () => {
  assert.equal(one({ ...day, weight_kg: 165.7 }).days[0].warnings.length, 2);
  assert.equal(one({ date: '2026-12-18', weight_kg: 105.7 }, [{ date: '2026-12-11', weight_kg: 95 }]).days[0].warnings.length, 1);
  assert.equal(one({ date: '2026-12-18', weight_kg: 105.7 }, [{ date: '2026-06-11', weight_kg: 95 }]).days[0].warnings.length, 0);
});
test('two weighings on one day: the last one counts', () => {
  const r = one([{ ...day, time: '20:00', weight_kg: 106 }, day]);
  assert.ok(r.days.length === 1 && r.days[0].row.weight_kg === 106 && r.days[0].twice);
});
test('importing again updates the day and keeps the other values', () => {
  const repo = makeRepo(openDb(':memory:'));
  repo.saveSettings({ names: { me: 'N', p2: 'L' } });
  repo.upsert('body_logs', { ...day, owner: 'me' });
  repo.upsert('body_logs', { owner: 'me', date: day.date, weight_kg: 105 });
  repo.upsert('body_logs', { owner: 'p2', date: day.date, weight_kg: 60 });
  const rows = repo.all().body_logs;
  assert.equal(rows.length, 2);
  assert.ok(rows[0].weight_kg === 105 && rows[0].bmi === 30.2 && rows[0].body_type === 'Obese Type');
  assert.throws(() => repo.transaction(() => [{ owner: 'me', date: '2026-12-01', weight_kg: 1 }, { owner: 'me' }].map((b) => repo.upsert('body_logs', b))));
  assert.equal(repo.all().body_logs.length, 2);
});
test('the last value can be older than the last weighing', () => {
  const r = lastTwo([{ date: '2026-12-01', bmi: 30 }, { date: '2026-12-08' }, { date: '2026-11-01', bmi: 31 }], 'bmi');
  assert.ok(r.now.bmi === 30 && r.before.bmi === 31);
});
