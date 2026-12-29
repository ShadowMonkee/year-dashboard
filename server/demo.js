// npm run demo: the app with two invented people and half a year of invented data. Nothing is kept, and your own data is not touched.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, makeRepo } from './db.js';
import { makeAuth } from './auth.js';
import { today, addDays, isoDow, weekStart } from '../public/js/lib.js';

// The same "random" numbers each time, so the demo always looks the same.
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b, step = 1) => Math.round((a + rnd() * (b - a)) / step) * step;

export function fill(repo, t = today()) {
  const year = Number(t.slice(0, 4));
  repo.saveSettings({ names: { me: 'Ana', p2: 'Ben', us: 'Us' }, year, currency: 'EUR', numberLocale: 'en-IE', readingGoal: 18, everyday: 0 });
  const day = (n) => addDays(t, n);
  const add = (table, rows) => rows.map((r) => repo.create(table, r));

  const habits = [
    [{ title: 'Read', kind: 'count', target: 20, unit: 'min', owner: 'me', icon: '📖', color: 'lavender', flower: 'tulip', area: 'mind' }, 0.82],
    [{ title: 'Water', kind: 'count', target: 8, unit: 'glasses', owner: 'me', icon: '💧', color: 'sky', flower: 'bell', display: 'water', area: 'health' }, 0.75],
    [{ title: 'Walk outside', owner: 'us', icon: '🚶', color: 'sage', flower: 'daisy', area: 'health' }, 0.8],
    [{ title: 'Stretch', owner: 'me', icon: '🧘', color: 'rose', flower: 'poppy', area: 'health' }, 0.62],
    [{ title: 'Guitar', kind: 'count', target: 15, unit: 'min', owner: 'p2', icon: '🎸', color: 'peach', flower: 'lupine', area: 'fun' }, 0.6],
    [{ title: 'Phone away at dinner', owner: 'us', icon: '🌙', color: 'sand', flower: 'aster', area: 'love' }, 0.7],
  ];
  for (const [h, chance] of habits) {
    const { id } = repo.create('habits', h);
    for (let i = 200; i >= 0; i--) if (i ? rnd() < (i < 9 ? 0.93 : chance) : rnd() < 0.5) repo.create('habit_logs', { habit_id: id, date: day(-i), value: h.target ? (h.display === 'water' && !i ? 5 : h.target) : 1 });
  }

  const [italy, cushion] = add('funds', [
    { name: 'Two weeks in Italy', target: 2400, deadline: day(130), owner: 'us' },
    { name: 'Emergency cushion', target: 6000, owner: 'us' },
  ]);
  for (let m = 5; m >= 0; m--) add('fund_contributions', [{ fund_id: italy.id, amount: 260, date: day(-m * 30 - 3), owner: 'us' }, { fund_id: cushion.id, amount: 420, date: day(-m * 30 - 3), owner: 'us' }]);
  const end = `${year}-12-31`;
  const [, half, balcony] = add('goals', [
    { title: 'Read 18 books', area: 'mind', owner: 'me', year, kind: 'number', target_value: 18, current_value: 8, unit: 'books', due_date: end, why: 'Less phone, more stories' },
    { title: 'Run a half marathon', area: 'health', owner: 'p2', year, kind: 'number', target_value: 21, current_value: 14, unit: 'km', due_date: end },
    { title: 'A green balcony', area: 'home', owner: 'us', year, kind: 'milestones', due_date: end },
    { title: 'Two weeks in Italy', area: 'fun', owner: 'us', year, kind: 'fund', fund_id: italy.id },
    { title: 'Dinner with friends every month', area: 'family', owner: 'us', year, kind: 'number', target_value: 12, current_value: 9, unit: 'dinners', due_date: end },
    { title: 'Finish the design course', area: 'work', owner: 'me', year, kind: 'number', target_value: 10, current_value: 7, unit: 'lessons', due_date: end },
  ]);
  const tasks = add('tasks', [
    { title: 'Book the ferry to Capri', owner: 'me', due_date: t, minutes: 15 },
    { title: 'Send the design homework', owner: 'me', due_date: t, minutes: 30, steps: [{ title: 'Open the file' }, { title: 'Check the colours' }, { title: 'Send it' }] },
    { title: 'Call grandma', owner: 'us', due_date: t, minutes: 15 },
    { title: 'Long run, 14 km', owner: 'p2', due_date: t, minutes: 90, goal_id: half.id },
    { title: 'Buy pots and soil', owner: 'us', due_date: day(-9), goal_id: balcony.id },
    { title: 'Plant herbs and tomatoes', owner: 'us', due_date: day(3), goal_id: balcony.id, minutes: 45 },
    { title: 'Hang the lights', owner: 'p2', due_date: day(6), goal_id: balcony.id, minutes: 30 },
    { title: 'Renew the passport', owner: 'p2', due_date: day(8), minutes: 20 },
    { title: 'Learn to make pasta', owner: 'us', state: 'someday' },
  ]);
  repo.create('task_completions', { task_id: tasks[4].id, date: day(-9) });
  repo.create('task_completions', { task_id: tasks[2].id, date: t });
  add('events', [
    { title: 'Coffee with Mara', date: t, start_time: '10:30', end_time: '11:30', owner: 'me', category: 'event', location: 'Corner Café' },
    { title: 'Dinner and a film', date: t, start_time: '19:00', end_time: '22:00', owner: 'us', category: 'event' },
    { title: 'Dentist', date: day(2), start_time: '09:00', end_time: '09:45', owner: 'p2', category: 'appointment' },
    { title: 'Yoga class', date: day(-41), start_time: '18:00', end_time: '19:00', owner: 'me', category: 'event', recurrence: 'weekly' },
    { title: 'Design course', date: day(-39), start_time: '17:30', end_time: '19:00', owner: 'me', category: 'event', recurrence: 'weekly' },
    { title: 'Brunch at Tom’s', date: day(-8), start_time: '11:00', owner: 'us', category: 'event' },
    { title: 'Haircut', date: day(-17), start_time: '16:00', owner: 'p2', category: 'appointment' },
    { title: 'Museum day', date: day(-15), owner: 'us', category: 'event' },
    { title: 'Football with Tom', date: day(-12), start_time: '20:00', end_time: '21:30', owner: 'p2', category: 'event' },
    { title: 'Concert in the park', date: day(12), start_time: '20:00', owner: 'us', category: 'event', countdown: true },
  ]);

  const nights = ['A calm day. We cooked together.', 'Long day at work, good walk after.', 'Slept badly, but the evening was lovely.', 'Sunshine all day.'];
  for (let i = 45; i >= 0; i--) {
    for (const owner of ['me', 'p2']) {
      repo.create('sleep_logs', { owner, date: day(-i), hours: between(6.5, 8.5, 0.25) });
      if (i) repo.create('journal_entries', { owner, date: day(-i), mood: between(3, 5), energy: between(2, 5), good: ['Morning coffee on the balcony', 'A message from an old friend', 'Fresh bread'].slice(0, between(1, 3)), note: rnd() < 0.3 ? nights[between(0, 3)] : '' });
    }
  }
  const areas = repo.settings().areas.map((a) => a.key);
  for (let w = 8; w >= 1; w--) for (const owner of ['me', 'p2']) repo.create('checkins', { owner, week_start: addDays(weekStart(t), -7 * w), scores: Object.fromEntries(areas.map((k, i) => [k, Math.min(10, between(5, 8) + (i % 3 === 0 ? 1 : 0) + (w < 4 ? 1 : 0))])), wins: 'Three evenings without a screen', focus: 'Get to bed before eleven' });

  add('books', [
    ['The Cloud Garden', 'I. Marsh', 'reading', '#3d6fa8', 'me'], ['Slow Rivers', 'T. Vale', 'reading', '#a8603d', 'p2'], ['Salt and Lemon', 'R. Oliva', 'reading', '#c79a3b', 'me'],
    ['A House of Maps', 'E. Winter', 'done', '#5b4a8a', 'me'], ['The Night Baker', 'J. Holm', 'done', '#8a3d4d', 'me'], ['Letters to the Sea', 'M. Coral', 'done', '#2f7d74', 'p2'], ['Small Hours', 'N. Ashe', 'done', '#46536b', 'me'], ['The Orchard Year', 'L. Field', 'done', '#6d8a3d', 'me'], ['North by Tram', 'O. Lind', 'done', '#b0713a', 'p2'], ['Paper Moons', 'S. Ito', 'done', '#7a4a78', 'me'], ['The Last Lighthouse', 'C. Reed', 'done', '#3a6b8a', 'me'],
    ['Bread for Beginners', 'A. Mill', 'want', '#a88a4d', 'us'],
  ].map(([title, author, status, color, owner], i) => ({ title, author, status, color, owner, ...(status === 'done' && { rating: between(3, 5), finished_on: [day(-(i - 2) * 14), `${year}-01-02`].sort().at(-1) }) })));

  const dishes = add('recipes', [
    { title: 'Lemon pasta', minutes: 20, ingredients: ['400 g pasta', '2 lemons', '80 g parmesan', '1 basil'] },
    { title: 'Tomato soup', minutes: 30, ingredients: ['1 kg tomatoes', '1 onion', '200 ml cream'] },
    { title: 'Chickpea curry', minutes: 35, ingredients: ['2 cans chickpeas', '1 can coconut milk', '250 g rice', '1 onion'] },
    { title: 'Pizza night', minutes: 60, ingredients: ['500 g flour', '2 mozzarella', '1 can tomatoes'] },
  ]);
  dishes.forEach((r, i) => repo.create('meals', { date: day(i), slot: 'dinner', kind: 'cook', recipe_id: r.id, owner: i % 2 ? 'p2' : 'me' }));
  add('grocery_items', [['Lemons', '2'], ['Basil', '1'], ['Milk', '2 l'], ['Bread', '1'], ['Tomatoes', '1 kg'], ['Rice', '250 g']].map(([title, qty]) => ({ title, qty })));
  const chores = add('chores', [
    { title: 'Vacuum', every: 1, unit: 'week', next_due: t, share: 'alternate', turn: 'p2', minutes: 25 },
    { title: 'Clean the bathroom', every: 1, unit: 'week', next_due: day(1), share: 'alternate', turn: 'me', minutes: 30 },
    { title: 'Change the sheets', every: 2, unit: 'week', next_due: day(4), share: 'alternate', turn: 'me', minutes: 15 },
    { title: 'Descale the kettle', kind: 'upkeep', every: 3, unit: 'month', next_due: day(20), share: 'us' },
  ]);
  for (const [i, c] of chores.slice(0, 2).entries()) for (let w = 1; w <= 4; w++) repo.create('chore_logs', { chore_id: c.id, date: day(-7 * w + i), owner: (w + i) % 2 ? 'me' : 'p2' });
  add('home_records', [{ title: 'Washing machine', kind: 'warranty', owner: 'us', shop: 'Home Store', price: 540, expires_on: day(160) }]);
  const [trip] = add('trips', [{ title: 'Italy by train', place: 'Naples and Capri', start_date: day(131), end_date: day(144), owner: 'us', budget: 2400, fund_id: italy.id }]);
  add('trip_items', [
    { trip_id: trip.id, title: 'Night train to Rome', kind: 'train', booking: 'booked', date: day(131), time: '20:40', cost: 180 },
    { trip_id: trip.id, title: 'Room with a view', kind: 'stay', booking: 'booked', date: day(132), end_date: day(138), cost: 720 },
    { trip_id: trip.id, title: 'Ferry to Capri', kind: 'other', booking: 'todo', date: day(138), cost: 60 },
  ]);
  add('trip_packing', ['Passports', 'Sun cream', 'Camera', 'Good shoes'].map((title, i) => ({ trip_id: trip.id, title, owner: 'us', packed: i < 1 })));
  add('people', [
    { name: 'Mara', circle: 'friends', owner: 'me', birthday: day(17), keep_days: 30, likes: 'Plants, strong coffee' },
    { name: 'Grandma Lucia', circle: 'family', owner: 'us', birthday: day(48), keep_days: 14, give_gift: true, likes: 'Crosswords, lavender' },
    { name: 'Tom', circle: 'friends', owner: 'p2', birthday: day(95), keep_days: 60 },
  ]);
  add('bucket_items', [
    { title: 'See the northern lights', owner: 'us', size: 'big', cost: 1800 }, { title: 'Sleep under the stars', owner: 'us', size: 'weekend', cost: 60 }, { title: 'Pottery evening', owner: 'us', size: 'evening', cost: 70 },
    { title: 'Swim in a lake at sunrise', owner: 'us', size: 'day', done_on: day(-60), memory: 'Cold, quiet and perfect.' },
  ]);
  add('routines', [
    { title: 'Slow morning', owner: 'me', part: 'morning', steps: ['Open the window', { title: 'Stretch', minutes: 5 }, 'Make the bed', { title: 'Coffee and three lines in the journal', minutes: 10 }] },
    { title: 'Close the day', owner: 'us', part: 'evening', steps: ['Tidy the kitchen', 'Lay out clothes', 'Phones in the hall'] },
  ]);
  const [run] = add('challenges', [{ title: '30 days without sugar', owner: 'us', start_date: day(-16), days: 30, skips: 3, reward: 'Dinner at the little Italian place' }]);
  for (let i = 16; i > 0; i--) for (const owner of ['me', 'p2']) repo.create('challenge_logs', { challenge_id: run.id, date: day(-i), owner, status: owner === 'p2' && i === 7 ? 'missed' : 'done' });
  add('notes', [{ title: 'Gift for Mara', body: 'The blue vase from the Saturday market', owner: 'me', status: 'kept', color: 'sky', pinned: true }, { body: 'Ask Ben about the bike lock', owner: 'me', status: 'inbox' }]);

  add('regulars', [
    { title: 'Salaries', kind: 'income', amount: 4350, every: 'month', date: `${t.slice(0, 7)}-01` },
    { title: 'Rent', kind: 'cost', amount: 1180, every: 'month', date: day(3) },
    { title: 'Power and internet', kind: 'cost', amount: 145, every: 'month', date: day(6) },
    { title: 'Car insurance', kind: 'cost', amount: 260, every: 'half', date: day(40) },
  ]);
  const cats = add('budget_categories', [['Groceries', 520], ['Eating out', 180], ['Transport', 140], ['Fun', 160], ['Home', 120]].map(([name, monthly_limit], sort) => ({ name, monthly_limit, sort })));
  const shops = [['Market', 'Bakery'], ['Corner Café', 'Pizza place'], ['Train ticket', 'Fuel'], ['Cinema', 'Concert tickets'], ['Paint', 'Plants']];
  for (let i = 95; i >= 0; i--) if (rnd() < 0.62) { const c = Math.min(4, Math.floor(rnd() * rnd() * 7)); repo.create('transactions', { date: day(-i), amount: between(6, [58, 38, 30, 32, 34][c], 0.5), category_id: cats[c].id, owner: rnd() < 0.5 ? 'me' : 'p2', note: shops[c][between(0, 1)] }); }

  for (let i = 60; i >= 0; i -= 2) repo.create('body_logs', { owner: 'me', date: day(-i), weight_kg: Math.round((66.5 - (60 - i) * 0.03 + rnd() * 0.5) * 10) / 10, body_fat_pct: Math.round((27 - (60 - i) * 0.02 + rnd() * 0.4) * 10) / 10 });
  repo.create('week_plans', { week: addDays(t, 1 - isoDow(t)), goal: 'Finish the balcony together', planned: true });
  repo.create('workout_plans', { title: 'Strong at home', owner: 'p2', days: [1, 4], exercises: ['Squat 3x10 20 kg', 'Push-up 3x12', 'Row 3x10 16 kg'] });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 4340;
  const dir = mkdtempSync(path.join(tmpdir(), 'year-dashboard-demo-'));
  const file = path.join(dir, 'dashboard.db');
  const db = openDb(file);
  const repo = makeRepo(db);
  repo.transaction(() => fill(repo));
  db.prepare('UPDATE habits SET created_at = ?').run(new Date(Date.now() - 200 * 86400000).toISOString()); // the heat map starts on this day
  db.close();
  await makeAuth(path.join(dir, 'auth.json')).setup('demo', 'me');
  console.log(`\n  The demo starts with two invented people, Ana and Ben.\n\n  1. Open http://127.0.0.1:${port}\n  2. Choose Ana, and type the PIN: demo\n\n  Ctrl + C stops it and deletes its data.`);
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const app = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(root, 'server.js')], { stdio: ['inherit', 'ignore', 'inherit'], cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DB_FILE: file } });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => app.kill('SIGTERM'));
  app.on('exit', (code) => { rmSync(dir, { recursive: true, force: true }); process.exit(code ?? 0); });
}
