// Day wrapped: collects everything that the app knows about each past day. Rules only, no drawing here.
import { inWords } from './who.js';
import { ds, today, addDays, expandEvents, taskOccursOn, isRecurring, occurrenceKey, visible, money } from './lib.js';
import { stepsOf, setText, nameKey } from './rules.js';
import { medsOn, isTaken } from './daily.js';

const DAY = /^\d{4}-\d\d-\d\d$/;
const local = (iso) => { const d = new Date(iso || NaN); return Number.isNaN(d.getTime()) ? null : { date: ds(d), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }; };
const cut = (s, n = 160) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const SLOT = { breakfast: ['Breakfast', 'morning', '08:00'], lunch: ['Lunch', 'afternoon', '12:30'], dinner: ['Dinner', 'evening', '19:00'] };
export const PARTS = [['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'], ['any', 'Some time that day']];
export const partOf = (x) => x.part || (!x.time ? 'any' : x.time < '12:00' ? 'morning' : x.time < '18:00' ? 'afternoon' : 'evening');

// Map of date -> items. One pass over the data. shows(page) is false for pages that are switched off or not allowed.
const cache = new WeakMap();
export function daysOf(data, d, shows = () => true, now = today()) {
  const old = cache.get(data);
  if (old?.now === now) return old.map;
  const map = new Map();
  const add = (date, x) => { if (!DAY.test(date || '') || date > now) return; if (!map.has(date)) map.set(date, []); map.get(date).push(x); };
  // The time of a tick is only true when it was ticked on that day.
  const tick = (date, iso) => { const t = local(iso); return t?.date === date ? t.time : ''; };
  const by = (list) => new Map(list.map((x) => [x.id, x]));

  // A one-off task happened on the day of the tick, not on the day it was due.
  const tasks = by([...data.tasks, ...(data.dropped || [])]);
  for (const c of data.task_completions) {
    const t = tasks.get(c.task_id);
    if (!t) continue;
    const at = local(c.created_at);
    const date = isRecurring(t) || !at ? c.date : at.date;
    add(date, { kind: 'task', icon: 'check', time: tick(date, c.created_at), title: t.title, detail: t.goal_id ? d.goal(t.goal_id)?.title : '', owner: t.owner, act: 'editTask', id: t.id });
  }
  const routines = by(data.routines);
  if (shows('routines')) for (const l of data.routine_logs) {
    const r = routines.get(l.routine_id);
    if (!r || !(l.done || []).length) continue;
    const n = stepsOf(r).length;
    add(l.date, { kind: 'routine', icon: 'steps', part: { morning: 'morning', day: 'afternoon', evening: 'evening' }[r.part], title: r.title, detail: l.finished ? 'All steps done' : `${Math.min(l.done.length, n)} of ${n} steps`, owner: r.owner, href: '#/routines' });
  }
  const chores = by(data.chores);
  if (shows('household')) for (const l of data.chore_logs) { const c = chores.get(l.chore_id); if (c) add(l.date, { kind: 'chore', icon: 'broom', time: tick(l.date, l.created_at), title: c.title, owner: l.owner, href: '#/household' }); }
  if (shows('workouts')) for (const w of data.workouts) {
    if (w.status !== 'done') continue;
    const best = new Map();
    for (const s of d.sets(w.id)) if (s.done) { const k = nameKey(s.exercise); best.set(k, d.best([best.get(k), s].filter(Boolean))); }
    add(w.date, { kind: 'workout', icon: 'dumbbell', time: tick(w.date, w.created_at), title: w.title, detail: [w.minutes ? `${w.minutes} min` : '', ...[...best.values()].slice(0, 4).map((s) => `${s.exercise} ${setText(s)}`)].filter(Boolean).join(' · '), note: w.notes, owner: w.owner, href: `#/workouts/${w.id}` });
  }
  if (shows('meals')) for (const m of data.meals) add(m.date, { kind: 'meal', icon: 'meal', part: SLOT[m.slot]?.[1], sort: SLOT[m.slot]?.[2], title: d.mealTitle(m), detail: SLOT[m.slot]?.[0], note: m.notes, owner: m.owner, act: 'editMeal', id: m.id });
  if (shows('people')) {
    for (const x of data.person_talks) { const p = d.person(x.person_id); if (p) add(x.date, { kind: 'talk', icon: 'chat', title: `Talked to ${p.name}`, note: x.note, owner: x.owner, href: `#/people/${p.id}` }); }
    for (const g of data.gifts) { const p = d.person(g.person_id); if (p && g.status === 'given') add(g.given_on, { kind: 'gift', icon: 'gift', big: true, title: `Gift for ${p.name}: ${g.title}`, owner: p.owner, href: `#/people/${p.id}` }); }
  }
  if (shows('travel')) for (const i of data.trip_items) { const t = d.trip(i.trip_id); if (t && i.booking !== 'todo') add(i.date, { kind: 'plan', icon: 'plane', time: i.time, title: i.title, detail: [t.title, i.place].filter(Boolean).join(' · '), note: i.notes, owner: t.owner, href: `#/travel/${t.id}` }); }
  if (shows('bucket')) for (const b of data.bucket_items) add(b.done_on, { kind: 'bucket', icon: 'lantern', big: true, title: b.title, detail: 'From your bucket list', note: b.memory, img: b.image, owner: b.owner, act: 'editBucket', id: b.id });
  if (shows('library')) for (const b of data.books) if (b.status === 'done') add(b.finished_on, { kind: 'book', icon: 'book', big: true, title: `Finished “${b.title}”`, detail: [b.author, b.rating ? `${b.rating} of 5 stars` : ''].filter(Boolean).join(' · '), owner: b.owner, act: 'editBook', id: b.id });
  const challenges = by(data.challenges);
  if (shows('challenges')) for (const l of data.challenge_logs) { const c = challenges.get(l.challenge_id); if (c && l.status === 'done') add(l.date, { kind: 'challenge', icon: 'trophy', title: c.title, detail: 'Challenge day done', owner: l.owner, href: '#/challenges' }); }
  if (shows('notes')) for (const n of data.notes) { const at = local(n.created_at); if (at) add(at.date, { kind: 'note', icon: 'note', time: at.time, title: cut(n.title || n.body, 90), note: n.title ? n.body : '', owner: n.owner, href: '#/notes' }); }
  if (shows('checkin')) for (const c of data.checkins) { const at = local(c.created_at); if (at) add(at.date, { kind: 'checkin', icon: 'heart', time: at.time, title: 'Weekly check-in', detail: c.wins ? `Wins: ${cut(c.wins)}` : '', text: [c.struggles, c.focus].filter(Boolean).join(' '), owner: c.owner, href: '#/checkin' }); }
  if (shows('money')) {
    const funds = by(data.funds); const regulars = by(data.regulars); const debts = by(data.debts);
    for (const t of data.transactions) add(t.date, { kind: 'money', icon: 'wallet', title: t.note || d.category(t.category_id)?.name || (t.kind === 'income' ? 'Income' : 'Spending'), detail: `${t.kind === 'income' ? '+' : '−'}${money(t.amount)}${t.note && d.category(t.category_id) ? ` · ${d.category(t.category_id).name}` : ''}`, out: t.kind === 'income' ? 0 : t.amount, owner: t.owner, href: '#/money' });
    for (const p of data.payments) add(p.date, { kind: 'money', icon: 'wallet', title: regulars.get(p.regular_id)?.title || debts.get(p.debt_id)?.title || 'Payment', detail: `−${money(p.amount)}`, note: p.note, out: p.amount, owner: 'us', href: '#/money' });
    for (const c of data.fund_contributions) add(c.date, { kind: 'saving', icon: 'wallet', title: `${c.amount < 0 ? 'Taken from' : 'Saved for'} ${funds.get(c.fund_id)?.name || 'a goal'}`, detail: money(Math.abs(c.amount)), note: c.note, owner: c.owner, href: '#/money' });
  }
  // These show in the part about each person, so they are not lines of the story.
  for (const j of data.journal_entries) add(j.date, { kind: 'journal', quiet: true, title: 'Journal', text: [...(Array.isArray(j.good) ? j.good : []), j.note].filter(Boolean).join(' '), mood: j.mood, owner: j.owner });
  for (const s of data.sleep_logs) add(s.date, { kind: 'sleep', quiet: true, title: 'Sleep', owner: s.owner });
  for (const b of data.body_logs) add(b.date, { kind: 'body', quiet: true, title: 'Weighing', owner: b.owner });
  const habits = by(data.habits);
  for (const l of data.habit_logs) { const h = habits.get(l.habit_id); if (h && l.value > 0) add(l.date, { kind: 'habit', quiet: true, title: h.title, owner: h.owner }); }

  // Birthdays and other yearly events can start long ago, so the first saved day decides where they begin.
  const events = d.events('all');
  const first = [...map.keys(), ...events.filter((e) => e.recurrence !== 'yearly' && e.date <= now).map((e) => e.date)].reduce((a, x) => (x < a ? x : a), now);
  for (const e of expandEvents(events, first, now, { eachDay: true })) add(e.on, { kind: e.category === 'travel' ? 'trip' : 'event', icon: { travel: 'plane', birthday: 'gift' }[e.category] || 'calendar', big: ['travel', 'birthday'].includes(e.category), time: e.start_time, title: e.title, detail: [e.start_time && e.end_time ? `${e.start_time} to ${e.end_time}` : '', e.location].filter(Boolean).join(' · '), note: e.notes, owner: e.owner, event: e });

  for (const list of map.values()) list.sort((a, b) => (a.time || a.sort || '99').localeCompare(b.time || b.sort || '99'));
  cache.set(data, { now, map });
  return map;
}

// How one person was on that day. Null when nothing is saved.
export function personDay(data, d, owner, date) {
  const j = d.journal(owner, date);
  const good = (Array.isArray(j?.good) ? j.good : []).filter(Boolean);
  const meds = medsOn(data, owner, date).filter((m) => (local(m.created_at)?.date || '') <= date || isTaken(data, m.id, date));
  const out = { mood: j?.mood || null, energy: j?.energy ?? null, good, note: j?.note || '', sleep: d.sleep(owner, date), weight: data.body_logs.find((x) => x.owner === owner && x.date === date)?.weight_kg ?? null, meds: meds.length, taken: meds.filter((m) => isTaken(data, m.id, date)).length };
  return out.mood || out.energy != null || good.length || out.note || out.sleep != null || out.weight != null || out.taken ? out : null;
}

// Habits of that day. A habit that is in the archive now still counts when it was done then.
export function habitsDay(data, d, date, filter) {
  const list = data.habits.filter((h) => visible(h, filter) && (d.habitValue(h.id, date) > 0 || d.habitsOn(date, filter).includes(h)));
  return list.map((h) => ({ h, value: d.habitValue(h.id, date), met: d.habitMet(h, date) })).sort((a, b) => b.met - a.met);
}

// Planned for that day and still not done.
export const leftOpen = (data, d, date, filter) => data.tasks.filter((t) => visible(t, filter) && t.state !== 'someday' && taskOccursOn(t, date) && (local(t.created_at)?.date || date) <= date
  && !data.task_completions.some((c) => c.task_id === t.id && c.date === occurrenceKey(t, date)));

const MOOD_DAY = ['A rough day', 'A low day', 'An okay day', 'A good day', 'A great day'];
const n = (x, one, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
// One or two sentences about the day, made from the biggest things.
export function headline(items, people, names) {
  const moods = people.filter(([, p]) => p?.mood);
  const byMood = new Map(); // people with the same mood share one part of the sentence
  for (const [o, p] of moods) byMood.set(p.mood, [...(byMood.get(p.mood) || []), names[o]]);
  const mood = !moods.length ? '' : byMood.size === 1 ? `${MOOD_DAY[moods[0][1].mood - 1]}${moods.length === 1 && people.length > 1 ? ` for ${names[moods[0][0]]}` : ''}.`
    : `${[...byMood].map(([m, who]) => `${MOOD_DAY[m - 1].replace(/^An? /, (a) => a.toLowerCase())} for ${inWords(who, 'and')}`).join(', ')}.`.replace(/^./, (c) => c.toUpperCase());
  const count = (k) => items.filter((x) => x.kind === k).length;
  const events = items.filter((x) => x.kind === 'event' && !x.big);
  const parts = [
    ...items.filter((x) => x.big).map((x) => x.title),
    ...(events.length > 2 ? [n(events.length, 'event')] : events.map((x) => x.title)),
    count('workout') && n(count('workout'), 'workout'),
    count('task') && `${n(count('task'), 'task')} done`,
    count('chore') && `${n(count('chore'), 'chore')} done`,
  ].filter(Boolean).slice(0, 4);
  return [mood, parts.length ? `${parts.join(', ')}.` : ''].filter(Boolean).join(' ');
}

// Days where all words appear in one thing, the newest first.
export function findDays(map, query, filter) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const [date, items] of map) {
    const hits = items.filter((x) => { if (!visible(x, filter)) return false; const t = [x.title, x.detail, x.note, x.text].join(' ').toLowerCase(); return words.every((w) => t.includes(w)); });
    if (hits.length) out.push({ date, hits });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
