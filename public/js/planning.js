// Rules for "What now?" and the day plan. No screens here. Works in the browser and on the server.
import { today, addDays, isoDow, isRecurring, expandEvents, daysBetween, weekStart, visible } from './lib.js';
import { stepsOf, partNow } from './rules.js';
import { PEOPLE } from './who.js';

export const GUESS = 15; // minutes for a thing without a time
export const MAX_PICKS = 3;
export const ENERGY = [['low', 'Little'], ['normal', 'Normal'], ['high', 'A lot']];
export const span = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);

// Open things of one person on one day: { key, kind, id, title, minutes, energy, ref, ... }
export function things(d, owner, date, { routines = false } = {}) {
  const hidden = d.hidden;
  const out = d.tasksOn(date, owner).filter((t) => !d.isDone(t, date)).map((t) => ({
    key: `task-${t.id}`, kind: 'task', id: t.id, ref: t, title: t.title, minutes: t.minutes || null, energy: t.energy || 'normal', time: t.time || null, owner: t.owner,
    late: !isRecurring(t) && t.due_date && t.due_date < date ? daysBetween(t.due_date, date) : 0,
    dated: isRecurring(t) || !!t.due_date, movable: !isRecurring(t),
  }));
  if (!hidden.includes('household')) {
    out.push(...d.chores(owner).filter((c) => c.next_due <= date).map((c) => ({ key: `chore-${c.id}`, kind: 'chore', id: c.id, ref: c, title: c.title, minutes: c.minutes || null, energy: 'normal', owner: d.turn(c), late: daysBetween(c.next_due, date), dated: true, movable: false })));
  }
  if (routines && !hidden.includes('routines')) {
    out.push(...d.routinesOn(date, owner).filter((r) => !d.routineDone(r, date)).map((r) => ({ key: `routine-${r.id}`, kind: 'routine', id: r.id, ref: r, title: r.title, minutes: stepsOf(r).reduce((a, s) => a + (s.minutes || 2), 0), energy: 'low', part: r.part, owner: r.owner, late: 0, dated: true, movable: false })));
  }
  return out;
}

// The best thing to do first, with the reason in words. skip = keys the person said "not now" to.
export function suggest(d, owner, { minutes = 15, energy = 'normal', now = new Date(), skip = [] } = {}) {
  const date = today();
  const picks = d.dayPlan(owner, date)?.picks || [];
  const clock = now.getHours() * 60 + now.getMinutes();
  return things(d, owner, date, { routines: true }).filter((x) => !skip.includes(x.key)).map((x) => {
    let score = 0;
    let why = 'It is open, and it fits';
    const reason = (points, text) => { score += points; if (text) why = text; };
    if (!x.dated) { const g = x.ref.goal_id && d.goal(x.ref.goal_id); reason(g ? 12 : 6, g ? `The next step for “${g.title}”` : 'It has no date, so any day is good'); } else reason(20, 'It is planned for today');
    if (x.late) reason(Math.min(18, 8 + x.late), x.kind === 'chore' ? `Your turn, ${x.late} day${x.late === 1 ? '' : 's'} late` : x.late === 1 ? 'It waits since yesterday' : `It has waited ${x.late} days`);
    else if (x.kind === 'chore') reason(0, 'Your turn at home');
    if (x.part) { if (x.part === partNow(now.getHours())) reason(22, 'It belongs to this part of the day'); else reason(-15); }
    if (picks.includes(x.key)) reason(40, 'One of your three for today');
    if (x.time) {
      const [h, m] = x.time.split(':').map(Number);
      const gap = h * 60 + m - clock;
      if (gap <= 15) reason(45, gap < 0 ? `It was planned for ${x.time}` : `It is planned for ${x.time}`);
      else reason(-40); // later today has its own moment
    }
    const need = x.minutes ?? GUESS;
    const fits = need <= minutes;
    reason(fits ? 8 : -Math.min(minutes >= 30 ? 8 : 20, 6 + (need - minutes) / 10));
    if (energy === 'low') reason(x.energy === 'low' ? 14 : x.energy === 'high' ? -30 : 0);
    if (energy === 'high') reason(x.energy === 'high' ? 26 : x.energy === 'low' ? -4 : 0);
    return { ...x, score, why, fits };
  }).sort((a, b) => b.score - a.score || (a.minutes ?? GUESS) - (b.minutes ?? GUESS) || a.key.localeCompare(b.key));
}

// How full a day is. Things without a date count only when they are picked.
export function load(d, owner, date, picks = d.dayPlan(owner, date)?.picks || []) {
  const list = things(d, owner, date).filter((x) => x.dated || picks.includes(x.key));
  return { minutes: list.reduce((a, x) => a + (x.minutes ?? GUESS), 0), guessed: list.filter((x) => x.minutes == null).length, count: list.length };
}
export const eventsOn = (d, owner, date) => expandEvents(d.events(owner), date, date, { eachDay: true }).filter((e) => e.on === date);

// The free time the person gave last time, best from the same weekday.
export function usualTime(plans, owner, date) {
  const mine = plans.filter((p) => p.owner === owner && p.minutes && p.date < date).sort((a, b) => b.date.localeCompare(a.date));
  return (mine.find((p) => isoDow(p.date) === isoDow(date)) || mine[0])?.minutes || null;
}
// One-off tasks with a date that are still open in the evening. Tasks for "any day" are not asked every night.
export const leftovers = (d, owner, date) => things(d, owner, date).filter((x) => x.kind === 'task' && x.movable && x.dated);
// Tasks that have no day: late ones, open ones without a date, and the ones for "some day".
export function noDay(data, d, filter, vis) {
  const open = data.tasks.filter((t) => vis(t, filter) && !isRecurring(t) && !d.isDoneOnce(t));
  return {
    late: open.filter((t) => t.due_date && t.due_date < today()),
    open: open.filter((t) => !t.due_date && t.state !== 'someday'),
    someday: open.filter((t) => !t.due_date && t.state === 'someday'),
  };
}
export const weekDays = (start) => Array.from({ length: 7 }, (_, i) => addDays(start, i));

// ---------- The week, for everyone ----------
export const FREE = 120; // free minutes per day, until the person told the app in the morning plan
// The week to plan now: on Sunday the next one, else this one.
export const weekToPlan = (date = today()) => weekStart(isoDow(date) === 7 ? addDays(date, 1) : date);

// What one day holds for one person. Late tasks do not count, because they have no real day.
export function dayLoad(data, d, owner, date) {
  const tasks = d.tasksOn(date, owner).filter((t) => (isRecurring(t) || t.due_date === date) && !d.isDone(t, date));
  const chores = d.hidden.includes('household') ? [] : d.chores(owner).filter((c) => c.next_due === date);
  const minutes = [...tasks, ...chores].reduce((a, x) => a + (x.minutes ?? GUESS), 0);
  const usual = usualTime(data.day_plans, owner, date);
  const limit = usual || FREE;
  return { owner, date, tasks, chores, minutes, limit, guessed: !usual, full: minutes > limit, movable: tasks.filter((t) => !isRecurring(t)) };
}
// Days from today on that are too full, per person.
export const fullDays = (data, d, start) => weekDays(start).filter((date) => date >= today()).flatMap((date) => PEOPLE.map((o) => dayLoad(data, d, o, date)).filter((x) => x.full));
// How full a day gets for the people who do this task: 1 = exactly full.
export const fillWith = (data, d, task, date) => Math.max(...PEOPLE.filter((o) => visible(task, o)).map((o) => { const x = dayLoad(data, d, o, date); const own = x.tasks.some((t) => t.id === task.id) ? 0 : task.minutes ?? GUESS; return (x.minutes + own) / x.limit; }));
export function lightestDay(data, d, task, dates) {
  return dates.map((date) => [date, fillWith(data, d, task, date)]).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0]?.[0] || null;
}
// Tasks of everyone that need a day: late ones first. Of a yearly goal, only the next step.
export function waiting(data, d) {
  const { late, open } = noDay(data, d, 'all', visible);
  const shown = new Set(d.tasksOn(today(), 'all').map((t) => t.id));
  return [...late.sort((a, b) => a.due_date.localeCompare(b.due_date)), ...open.filter((t) => shown.has(t.id))];
}
