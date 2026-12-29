// A page with made-up things, so the look maker can show a look on the real Today page.
import { derive } from './model.js';
import { today, addDays } from './lib.js';
import todayView from './views/today.js';

export function samplePage(ctx) {
  const t = today(), me = ctx.user;
  const row = (list) => list.map((x, i) => ({ id: i + 1, owner: me, created_at: `${addDays(t, -60)}T08:00:00.000Z`, ...x }));
  const everyDay = { days: [1, 2, 3, 4, 5, 6, 7], kind: 'check', target: 1 };
  const data = {
    ...Object.fromEntries(Object.entries(ctx.data).map(([k, v]) => [k, Array.isArray(v) ? [] : v])),
    settings: { ...ctx.data.settings, hiddenPages: ['people', 'workouts', 'challenges', 'routines', 'meals'] },
    goals: row([{ title: 'Run 10 km', status: 'active', area: 'health', kind: 'number', target: 10, progress: 6 }]),
    habits: row([
      { ...everyDay, title: 'Morning walk', color: 'sage', flower: 'daisy' }, { ...everyDay, title: 'Read 20 pages', color: 'peach', flower: 'tulip' }, { ...everyDay, title: 'Stretch', color: 'lavender', flower: 'bell' },
      { ...everyDay, title: 'No sugar', color: 'rose', flower: 'poppy' }, { ...everyDay, title: 'Drink water', kind: 'count', target: 8, unit: 'glasses', color: 'sky', flower: 'lupine', display: 'water' },
    ]),
    tasks: row([{ title: 'Book the dentist', due_date: t }, { title: 'Water the plants', due_date: t }, { title: 'Call the bank', due_date: t }].map((x) => ({ recurrence: { freq: 'none' }, energy: 'normal', steps: [], state: 'open', ...x }))),
    task_completions: row([{ task_id: 2, date: t }]),
    events: row([{ title: 'Dinner with friends', date: addDays(t, 2), start_time: '19:30', category: 'event' }, { title: 'Weekend at the lake', date: addDays(t, 9), category: 'travel', countdown: 1 }].map((x) => ({ recurrence: 'none', ...x }))),
    sleep_logs: row([7, 6.5, 8, 7.5, 6, 8].map((hours, i) => ({ hours, date: addDays(t, -i) }))),
    books: row(['#7a2e3a', '#2f4a6b', '#3d5a4a', '#b0703a'].map((color, i) => ({ title: ['Dune', 'Emma', 'Walden', 'Ulysses'][i], status: i ? 'done' : 'reading', finished_on: i ? `${t.slice(0, 4)}-01-10` : '', color }))),
  };
  let id = 0;
  data.habit_logs = [1, 2, 5].flatMap((habit_id) => Array.from({ length: 40 }, (_, i) => ({ id: ++id, habit_id, date: addDays(t, -i), value: habit_id === 5 ? 5 : 1 })));
  const page = todayView.render({ data, d: derive(data), names: ctx.names, user: me, filter: 'all', state: {}, person: () => me, defaultOwner: () => me, shows: (k) => ctx.shows(k) && !data.settings.hiddenPages.includes(k) });

  // The menu and the bar at the top come from the real page.
  const frame = document.createElement('div');
  for (const part of ['.sidebar', '.topbar', '.tabbar']) frame.append(document.querySelector(part).cloneNode(true));
  frame.querySelector('.side-looks').innerHTML = '';
  frame.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#/today'));
  frame.querySelector('.topbar').insertAdjacentHTML('afterend', `<main data-view="today">${page}</main>`);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><base href="${location.origin}/"><link rel="stylesheet" href="/palettes.css"><link rel="stylesheet" href="/styles.css"><style>body{cursor:default}</style></head><body inert>${frame.innerHTML}</body></html>`;
}
